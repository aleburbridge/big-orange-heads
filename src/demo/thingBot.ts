import type { Frame } from '../arcade/thing/match'
import { solid } from '../arcade/thing/world'

export function arenaMove(f: Frame, seq: number) {
  // Descend between the two ledges before running under the card platform.
  const tx = f.genie && f.hasKey && f.y < 43 ? 21.5 : f.tx
  const dx = tx - f.x
  const move = Math.abs(dx) < 0.38 ? 0 : Math.sign(dx)
  const wall = solid(f.x + move * 0.98, f.y - 0.5)
  const climb = !f.genie || (!f.hasKey && (Math.abs(dx) < 13 || f.x < 27))
  const jump = f.grounded && (wall || (climb && f.ty < f.y - 1))
  const ax = (f.enemy?.x ?? f.x) - f.x,
    ay = (f.enemy?.y ?? f.y) - f.y,
    d = Math.hypot(ax, ay) || 1
  return { epoch: f.epoch, seq, move, jump, ax: ax / d, ay: ay / d }
}
