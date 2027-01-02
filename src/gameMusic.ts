import { useLayoutEffect, useRef } from 'react'
import running from '../assets/sound/temple-run/running.webm'
import { loadMusic, roundAudioContext } from './hostAudio'
import { isLive, isReady } from './messages'
import type { MatchView } from './views'

const waitingMix = { volume: 0.22, cutoff: 1400, reverb: 0 }

function roundTrack(file: string) {
  return {
    url: import.meta.env.BASE_URL + 'music/' + file + '.webm',
    digital: false,
    waiting: waitingMix,
    countdown: waitingMix,
  }
}

const tracks = {
  asyncChess: roundTrack('async-chess'),
  heartAttack: roundTrack('omega-genie'),
  geen: roundTrack('killer-queen-black'),
  bumperBalls: { ...roundTrack('lasvegas'), digital: true },
  templeRun: {
    url: running,
    digital: false,
    waiting: { volume: 0.22, cutoff: 1400, reverb: 0.5 },
    countdown: { volume: 0.38, cutoff: 3200, reverb: 0.2 },
  },
}
const clips = new Map<string, Promise<AudioBuffer>>()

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
  const track = tracks[game as keyof typeof tracks]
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
    if (!clip) return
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
      reflection?.disconnect()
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

const lobbyCutoff = 360
const lobbyVolume = 0.32
const fadeSeconds = 0.06

export function gameMusic(game: MatchView | undefined, demo: boolean) {
  if (!game && demo) return
  if (!game || game.phase === 'game') return { song: 'baiana' as const, muffled: true }
  if (game.cue?.kind === 'result' || game.cue?.kind === 'return') return
  if (game.phase === 'wish') return { song: 'sacred-springs' as const, muffled: false }
  if (
    game.game === 'penguins' &&
    (game.phase === 'showdown' || game.phase === 'showdownReady') &&
    game.cue?.kind !== 'announce'
  )
    return { song: 'metallic-madness' as const, muffled: game.phase !== 'showdown' || !!game.cue }
  if (game.phase !== 'twist' && game.phase !== 'ready' && game.phase !== 'playing') return

  const muffled = game.phase !== 'playing' || !!game.cue
  if (game.game === 'horseRace') return { song: 'baiana' as const, muffled }
}

// A single streaming source keeps its position as the lobby mix opens up.
function createMix(track: HTMLAudioElement, muffled: boolean) {
  const ctx = roundAudioContext()
  if (!ctx) {
    // Keep the volume transition on browsers without Web Audio.
    return (muffled: boolean) => {
      track.volume = muffled ? lobbyVolume : 1
    }
  }

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = muffled ? lobbyCutoff : ctx.sampleRate / 2
  const gain = ctx.createGain()
  gain.gain.value = muffled ? lobbyVolume : 1
  ctx.createMediaElementSource(track).connect(filter).connect(gain).connect(ctx.destination)

  return (muffled: boolean) => {
    const cutoff = muffled ? lobbyCutoff : ctx.sampleRate / 2
    const volume = muffled ? lobbyVolume : 1
    const time = ctx.currentTime
    filter.frequency.setTargetAtTime(cutoff, time, fadeSeconds)
    gain.gain.setTargetAtTime(volume, time, fadeSeconds)
  }
}

const mixes = new WeakMap<HTMLAudioElement, ReturnType<typeof createMix>>()

export function mixMusic(track: HTMLAudioElement, muffled: boolean) {
  let mix = mixes.get(track)
  if (!mix) {
    mix = createMix(track, muffled)
    mixes.set(track, mix)
  }
  mix(muffled)
}
