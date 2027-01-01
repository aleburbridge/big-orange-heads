import type { Frame } from '../arcade/penguins/match'
import { pickups } from '../arcade/penguins/ice'

// Drift across the target's line of fire and steer back toward safe ice.
export function penguinMove(f: Frame, step: number, example?: number) {
  const me = f.players[f.self!]
  if (me.out || f.winner) return
  const distance = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y)
  const target = f.players
    .filter((p) => !p.out && p.genie !== me.genie)
    .sort((a, b) => distance(a) - distance(b))[0]
  if (!target) return
  const phase = step * 0.17 + me.index * 2
  const angle = Math.atan2(target.x - me.x, me.y - target.y) + 0.14 * Math.sin(phase)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  const move = {
    epoch: f.epoch,
    seq: step + 1,
    yaw: Math.atan2(s, c),
    fire: me.genie || step % 19 === me.index * 2,
    strafe: clamp(0.62 * Math.sin(phase) - (me.x * c + me.y * s) * 0.16),
    forward: clamp((me.y * c - me.x * s) * 0.25 - 0.73),
  }
  // Skate toward a nearby weapon, keeping the aim on the opposing team.
  if (example && !f.pickup) {
    const weapon = example === 1 ? 'bomb' : 'burst'
    const spot = pickups.find((p) => p.weapon === weapon)
    if (spot && f.pickups.includes(weapon) && distance(spot) < 10) {
      const dx = spot.x - me.x,
        dy = spot.y - me.y
      move.strafe = clamp(dx * c + dy * s)
      move.forward = clamp(dx * s - dy * c)
    }
  }
  return move
}
