import type { Frame } from '../arcade/penguins/match'

// Drift across the target's line of fire and steer back toward safe ice.
export function penguinMove(f: Frame, step: number) {
  const me = f.players[f.self!]
  if (me.out || f.winner) return
  const distance = (p: typeof me) => Math.hypot(p.x - me.x, p.y - me.y)
  const target = f.players
    .filter((p) => !p.out && p.genie !== me.genie)
    .sort((a, b) => distance(a) - distance(b))[0]
  if (!target) return
  const phase = step * 0.17 + me.index * 2
  const angle = Math.atan2(target.x - me.x, me.y - target.y) + 0.14 * Math.sin(phase)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  return {
    epoch: f.epoch,
    seq: step + 1,
    yaw: Math.atan2(s, c),
    fire: me.genie || step % 19 === me.index * 2,
    strafe: clamp(0.62 * Math.sin(phase) - (me.x * c + me.y * s) * 0.16),
    forward: clamp((me.y * c - me.x * s) * 0.25 - 0.73),
  }
}
