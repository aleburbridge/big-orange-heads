import type { Body, Character, Field, Frame } from './types'

// Keep snapshots independent of the mutable world. Send only public motion and
// the recipient's input epoch. Rounding is confined to the wire, never physics.
function body({ x, y, vx, vy }: Body) {
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    vx: Math.round(vx * 100) / 100,
    vy: Math.round(vy * 100) / 100,
  }
}

export function frame(field: Field, seat: Character, twist = 'classic') {
  return phoneFrames(field, twist)(seat)
}

// One detached arena per broadcast. Only the seat and input epoch are private.
export function phoneFrames(field: Field, twist = 'classic') {
  const { tick, winner, score, goal, players, berries } = field
  const arena = {
    tick,
    winner,
    score,
    filled: field.filled.slice(),
    goal,
    genieMask: players.find((p) => p.genie)?.mask,
    twist,
    players: players.map((p) => ({
      ...body(p),
      genie: p.genie,
      facing: p.facing,
      grounded: p.grounded,
      carrying: p.carrying,
      size: p.size,
      out: p.out,
      protection: p.protection,
      dash: p.dash,
      dashX: p.dashX,
      dashY: p.dashY,
      charges: p.charges,
      capacity: p.capacity,
      cooldown: p.cooldown,
      winged: p.winged,
      flight: p.flight,
    })),
    bombs: field.bombs.map((b) => ({ ...body(b), fuse: b.fuse, large: b.large })),
    blasts: field.blasts.map((b) => ({ ...b })),
    berries: berries.filter((b) => b.carrier === undefined).map((b) => ({ ...body(b), burning: b.burning })),
  }
  return (seat: Character): Frame => ({ ...arena, self: seat.index, epoch: seat.epoch })
}
