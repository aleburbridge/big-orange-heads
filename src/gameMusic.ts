import { useLayoutEffect, useRef } from 'react'
import running from '../assets/sound/temple-run/running.webm'
import { decodeClip, roundAudioContext } from './audio'
import { isLive, isReady } from './messages'
import type { MatchView } from './views'

const waitingMix = { volume: 0.22, cutoff: 1400, reverb: 0 }
const muffled = { volume: 0.32, cutoff: 360, reverb: 0 }

function roundTrack(file: string, preview = waitingMix, volume = 0.55) {
  return {
    url: import.meta.env.BASE_URL + 'music/' + file + '.webm',
    digital: false,
    waiting: preview,
    countdown: preview,
    volume,
  }
}

const tracks = {
  horseRace: roundTrack('baiana', muffled, 1),
  penguins: roundTrack('metallic-madness', muffled, 1),
  wishes: roundTrack('sacred-springs', muffled, 1),
  asyncChess: roundTrack('async-chess'),
  heartAttack: roundTrack('omega-genie'),
  geen: roundTrack('killer-queen-black'),
  bumperBalls: { ...roundTrack('lasvegas'), digital: true },
  templeRun: {
    url: running,
    volume: 0.55,
    digital: false,
    waiting: { volume: 0.22, cutoff: 1400, reverb: 0.5 },
    countdown: { volume: 0.38, cutoff: 3200, reverb: 0.2 },
  },
}
// Keep only the most recent decode. A single stereo song can occupy over 100 MB.
let cached: { url: string; loading: Promise<AudioBuffer> } | undefined

type Mode = 'waiting' | 'countdown' | 'playing' | 'paused' | 'result'

export function musicMode(game?: Pick<MatchView, 'phase' | 'cue' | 'paused'>): Mode | undefined {
  if (!game) return
  if (game.cue?.kind === 'result') return 'result'
  if (!isReady(game.phase) && !isLive(game.phase)) return
  if (game.paused) return 'paused'
  if (game.cue?.kind === 'enter' || game.cue?.kind === 'intro' || game.cue?.kind === 'countdown')
    return 'countdown'
  if (!game.cue) return isReady(game.phase) ? 'waiting' : 'playing'
}

function roomReverb(ctx: AudioContext) {
  const room = ctx.createConvolver()
  const impulse = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  }
  room.buffer = impulse
  return room
}

export function createGameMusic(game: string) {
  const track = Object.hasOwn(tracks, game) && tracks[game as keyof typeof tracks]
  if (!track) return
  const { url } = track
  const ctx = roundAudioContext()
  if (!ctx) return

  const filter = ctx.createBiquadFilter()
  filter.frequency.value = track.waiting.cutoff
  let input: AudioNode = filter
  if (track.digital) {
    const digital = ctx.createWaveShaper()
    digital.curve = Float32Array.from(
      { length: 1025 },
      (_, i) => Math.min(15, Math.round((i - 512) / 32)) / 16,
    )
    digital.connect(filter)
    input = digital
  }
  const waiting = ctx.createGain()
  const playing = ctx.createGain()
  filter.connect(waiting).connect(ctx.destination)
  playing.connect(ctx.destination)
  waiting.gain.value = playing.gain.value = 0
  const reflection = track.waiting.reverb || track.countdown.reverb ? ctx.createGain() : undefined
  if (reflection) {
    reflection.gain.value = 0
    filter.connect(roomReverb(ctx)).connect(reflection).connect(ctx.destination)
  }

  let mode: Mode = 'paused'
  let clip: AudioBuffer | undefined
  let source: AudioBufferSourceNode | undefined
  let elapsed = 0
  let started = 0

  const sync = () => {
    const now = ctx.currentTime
    if (mode === 'paused' || mode === 'result') {
      if (source) {
        const fade = mode === 'result' ? 0.18 : 0.005
        waiting.gain.setTargetAtTime(0, now, fade)
        reflection?.gain.setTargetAtTime(0, now, fade)
        playing.gain.setTargetAtTime(0, now, fade)
        if (mode === 'result') {
          source.stop(now + 1.2)
          return
        }
        elapsed += now - started
        source.stop()
        source = undefined
      }
      return
    }
    if (!clip) {
      if (!pending) load()
      return
    }
    if (!source) {
      source = ctx.createBufferSource()
      source.buffer = clip
      source.loop = true
      source.connect(input)
      source.connect(playing)
      started = now
      source.start(now, elapsed % clip.duration)
    }
    // Match the preview's equal-power reverb mix and crossfade to the unfiltered loop.
    const mix = mode === 'playing' ? undefined : track[mode]
    const angle = ((mix?.reverb ?? 0) * Math.PI) / 2
    const volume = mix?.volume ?? 0
    if (mix) filter.frequency.setTargetAtTime(mix.cutoff, now, 0.015)
    waiting.gain.setTargetAtTime(volume * Math.cos(angle), now, 0.04)
    reflection?.gain.setTargetAtTime(volume * Math.sin(angle), now, 0.04)
    playing.gain.setTargetAtTime(mode === 'playing' ? track.volume : 0, now, 0.04)
  }

  // WebKit can advance a WebM media element while its Web Audio output is silent.
  // Retry a failed Ready load on the next active mix change, without a timer.
  let pending = false
  const load = () => {
    pending = true
    const loading = cached?.url === url ? cached.loading : decodeClip(ctx, url)
    cached = { url, loading }
    void loading.then(
      (buffer) => {
        pending = false
        clip = buffer
        sync()
      },
      () => {
        pending = false
        if (cached?.loading === loading) cached = undefined
      },
    )
  }
  load()
  return {
    setMode(next: Mode) {
      mode = next
      sync()
    },
    dispose() {
      mode = 'paused'
      source?.stop()
      waiting.disconnect()
      reflection?.disconnect()
      playing.disconnect()
    },
  }
}

// The lobby and horse selection share a loop. Keep the round's source through
// the result even if progression has already selected the next showdown.
export function gameMusic(
  game: Pick<MatchView, 'game' | 'phase' | 'cue' | 'paused'> | undefined,
  demo: boolean,
): { name: string; mode: Mode } | undefined {
  if (!game && demo) return
  if (!game || game.phase === 'game' || (game.phase === 'twist' && game.game === 'horseRace'))
    return { name: 'horseRace', mode: 'waiting' }
  if (game.cue?.kind === 'result') return { name: game.game, mode: 'result' }
  if (game.cue?.kind === 'return' || game.cue?.kind === 'announce') return
  if (game.phase === 'wish') return { name: 'wishes', mode: 'playing' }
  const mode = musicMode(game)
  if (mode) return { name: game.game, mode }
}

export function useGameMusic(game: MatchView | undefined, demo: boolean, silent: boolean) {
  const music = gameMusic(game, demo)
  const name = music?.name
  const mode = music && (silent || game?.paused ? 'paused' : music.mode)
  const id = game?.id
  const current = useRef<{ name: string; id?: string; player: ReturnType<typeof createGameMusic> }>(undefined)

  useLayoutEffect(() => {
    const previous = current.current
    if (mode === 'result') {
      previous?.player?.setMode(mode)
      return
    }
    if (previous && (previous.name !== name || previous.id !== id)) {
      previous.player?.dispose()
      current.current = undefined
    }
    if (!name || !mode) return
    if (!current.current && mode !== 'paused') current.current = { name, id, player: createGameMusic(name) }
    current.current?.player?.setMode(mode)
  }, [id, name, mode])

  useLayoutEffect(() => {
    return () => {
      current.current?.player?.dispose()
      current.current = undefined
    }
  }, [])
}
