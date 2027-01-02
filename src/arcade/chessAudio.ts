import { gameAudio } from './gameAudio'

// The saved puzzle effects include lead-ins. Use the landing portion for piece clicks.
const clips = {
  human: { offset: 0.54, volume: 0.5 },
  genie: { offset: 0.6, volume: 0.5 },
  capture: { offset: 0.34, volume: 0.65 },
  guard: { offset: 0, volume: 0.7 },
  check: { offset: 0, volume: 0.52 },
  checkmate: { offset: 0, volume: 0.85 },
  promote: { offset: 0, volume: 0.55 },
  illegal: { offset: 0, volume: 0.24 },
  start: { offset: 0.1, volume: 0.55 },
  defend: { offset: 0, volume: 0.65 },
  tenseconds: { offset: 0.16, volume: 1 },
}
type Cue = keyof typeof clips

export function chessAudio() {
  const audio = gameAudio('chess', Object.keys(clips))
  if (!audio) return
  const next = new Map<Cue, number>()
  return {
    play(cue: Cue, delay = 0) {
      const at = audio.ctx.currentTime + delay
      // Simultaneous phone inputs can otherwise stack the same waveform.
      if (at < (next.get(cue) ?? 0)) return
      if (audio.play(cue, { ...clips[cue], at })) next.set(cue, at + (cue === 'illegal' ? 0.35 : 0.03))
    },
    silence() {
      audio.silence()
      next.clear()
    },
    stop: audio.stop,
  }
}
