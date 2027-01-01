import { useLayoutEffect, useRef } from 'react'
import running from '../assets/sound/temple-run/running.webm'
import { loadMusic, roundAudioContext } from './hostAudio'
import { isLive, isReady } from './messages'
import type { MatchView } from './views'

const tracks: Record<string, string> = {
  bumperBalls: import.meta.env.BASE_URL + 'music/lasvegas.mp3',
  templeRun: running,
}
const clips = new Map<string, Promise<AudioBuffer>>()

type Mode = 'waiting' | 'playing' | 'paused' | 'result'

export function musicMode(game?: Pick<MatchView, 'phase' | 'cue' | 'paused'>): Mode | undefined {
  if (!game) return
  if (game.cue?.kind === 'result') return 'result'
  const waiting = isReady(game.phase) || game.cue?.kind === 'enter' || game.cue?.kind === 'countdown'
  if (!waiting && (!isLive(game.phase) || game.cue)) return
  if (game.paused) return 'paused'
  return waiting ? 'waiting' : 'playing'
}

export function createGameMusic(game: string) {
  const url = tracks[game]
  if (!url) return
  const ctx = roundAudioContext()
  if (!ctx) return

  // Quantize the waveform to 32 levels, then roll off the high frequencies.
  const digital = ctx.createWaveShaper()
  digital.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.min(15, Math.round((i - 512) / 32)) / 16)
  const filter = ctx.createBiquadFilter()
  filter.frequency.value = 1400
  const waiting = ctx.createGain()
  const playing = ctx.createGain()
  digital.connect(filter).connect(waiting).connect(ctx.destination)
  playing.connect(ctx.destination)
  waiting.gain.value = playing.gain.value = 0

  let mode: Mode = 'paused'
  let clip: AudioBuffer | undefined
  let source: AudioBufferSourceNode | undefined
  let elapsed = 0
  let started = 0

  const sync = () => {
    const now = ctx.currentTime
    if (mode === 'paused') {
      if (source) {
        elapsed += now - started
        source.stop()
        source = undefined
      }
      return
    }
    if (mode === 'result') {
      if (source) {
        waiting.gain.setTargetAtTime(0, now, 0.18)
        playing.gain.setTargetAtTime(0, now, 0.18)
        source.stop(now + 1.2)
      }
      return
    }
    if (!clip) return
    if (!source) {
      source = ctx.createBufferSource()
      source.buffer = clip
      source.loop = true
      source.connect(digital)
      source.connect(playing)
      started = now
      source.start(now, elapsed % clip.duration)
    }
    // Crossfade the two paths without restarting the loop at the first input.
    waiting.gain.setTargetAtTime(mode === 'waiting' ? 0.22 : 0, now, 0.04)
    playing.gain.setTargetAtTime(mode === 'playing' ? 0.55 : 0, now, 0.04)
  }

  const loading = clips.get(url) ?? loadMusic(ctx, url)
  clips.set(url, loading)
  void loading.then(
    (buffer) => {
      clip = buffer
      sync()
    },
    () => clips.delete(url),
  )
  return {
    setMode(next: Mode) {
      mode = next
      sync()
    },
    dispose() {
      mode = 'paused'
      source?.stop()
      waiting.disconnect()
      playing.disconnect()
    },
  }
}

export function useGameMusic(game?: MatchView) {
  const mode = musicMode(game)
  const id = mode && game?.roundId
  const name = mode && game?.game
  const player = useRef<ReturnType<typeof createGameMusic>>(undefined)
  useLayoutEffect(() => {
    if (!id || !name) return
    const music = createGameMusic(name)
    player.current = music
    return () => {
      music?.dispose()
      player.current = undefined
    }
  }, [id, name])
  useLayoutEffect(() => {
    if (mode) player.current?.setMode(mode)
  }, [id, name, mode])
}
