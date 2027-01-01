import { roundAudioContext } from './hostAudio'
import type { MatchView } from './views'

const lobbyCutoff = 360
const lobbyVolume = 0.32
const fadeSeconds = 0.06

export function gameMusic(game: MatchView | undefined, demo: boolean) {
  if (!game && demo) return
  if (!game || game.phase === 'game') return { song: 'baiana' as const, muffled: true }
  if (game.cue?.kind === 'result' || game.cue?.kind === 'return') return
  if (game.phase === 'wish') return { song: 'sacred-springs' as const, muffled: false }
  if (game.phase !== 'twist' && game.phase !== 'ready' && game.phase !== 'playing') return

  const muffled = game.phase !== 'playing' || !!game.cue
  if (game.game === 'horseRace') return { song: 'baiana' as const, muffled }
  if (game.game === 'penguins') return { song: 'metallic-madness' as const, muffled }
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
