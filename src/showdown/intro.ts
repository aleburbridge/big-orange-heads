import { countdownSeconds, type RoundCue } from '../messages'

export const spawnMs = 1800

// Only the display clock runs before play. Negative seconds keep delayed spawn
// frames ordered behind the reliable countdown beats and the first live frame.
export function introTime(cue: RoundCue | undefined, elapsed: number) {
  if (cue?.kind === 'enter') return -countdownSeconds - spawnMs / 1000
  if (cue?.kind === 'intro') return -countdownSeconds - Math.max(1, spawnMs - elapsed) / 1000
  if (cue?.kind === 'countdown') return -cue.count
  return 0
}

// The arena already stores the riders in order around the rim. Leave a beat
// after the last landing so everyone can find their name before the count.
export function spawnHeight(time: number, index: number, total: number, reduced: boolean) {
  const elapsed = time + countdownSeconds + spawnMs / 1000
  const age = elapsed - (0.85 * index) / Math.max(1, total - 1)
  if (age < 0 || (reduced && age < 0.45)) return
  if (age < 0.45) return 1.8 * (1 - (age / 0.45) ** 2)
  const bounce = (age - 0.45) / 0.21
  return reduced || bounce >= 1 ? 0 : 0.4 * bounce * (1 - bounce)
}
