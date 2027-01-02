import { gameAudio } from '../gameAudio'
import type { Cue } from './match'

// Skip leading silence on the three original snowball and fall cues. Keep one voice per type per tick batch.
export function soundBank() {
  const offsets = {
    fire_bdn: 0.029,
    impact_bdn: 0.018,
    GuiPenguinDeath: 0.05,
    bonus: 0,
    fire_rafale: 0,
    impact_rafale: 0,
    impact_geante: 0,
    explosion: 0,
  } satisfies Record<Cue, number>
  const audio = gameAudio('penguins', Object.keys(offsets))
  if (!audio) return
  const next = new Map<Cue, number>()
  return {
    play(key: Cue) {
      const now = audio.ctx.currentTime
      if (now < (next.get(key) ?? 0)) return
      if (audio.play(key, { volume: key === 'fire_bdn' ? 0.85 : 0.26, offset: offsets[key] }))
        next.set(key, now + 0.065)
    },
    pause: audio.pause,
    stop: audio.stop,
  }
}
