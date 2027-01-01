import { roundAudioContext } from './hostAudio'
import type { MatchView } from './views'

const lobbyCutoff = 360
const lobbyVolume = 0.32
const fadeSeconds = 0.06

export function gameMusicMode(game: MatchView | undefined, demo: boolean) {
  if (!game) return demo ? 'off' : 'lobby'
  if (game.paused) return 'off'
  if (game.phase === 'game') return 'lobby'
  if (game.game !== 'horseRace') return 'off'
  if (game.phase === 'twist' || game.phase === 'ready') return 'lobby'
  if (game.phase === 'playing') {
    if (!game.cue) return 'playing'
    if (game.cue.kind === 'enter') return 'lobby'
  }
  return 'off'
}

// A single streaming source keeps its position as the lobby mix opens up.
export function createGameMusic(track: HTMLAudioElement) {
  const ctx = roundAudioContext()
  if (!ctx) {
    // Keep the volume transition on browsers without Web Audio.
    return (playing: boolean) => {
      track.volume = playing ? 1 : lobbyVolume
    }
  }

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = lobbyCutoff
  const gain = ctx.createGain()
  gain.gain.value = lobbyVolume
  ctx.createMediaElementSource(track).connect(filter).connect(gain).connect(ctx.destination)

  return (playing: boolean) => {
    const cutoff = playing ? ctx.sampleRate / 2 : lobbyCutoff
    const volume = playing ? 1 : lobbyVolume
    const time = ctx.currentTime
    filter.frequency.setTargetAtTime(cutoff, time, fadeSeconds)
    gain.gain.setTargetAtTime(volume, time, fadeSeconds)
  }
}
