import type { Emit } from './events'
import { record } from '../shared'
import { clamp, halfHeight, halfWidth, hz, move, supported } from './physics'
import type { Arena, Build, Character, Point } from './types'

function neutral() {
  return {
    seq: 0,
    edge: 0,
    x: 0,
    y: 0,
    jumpHeld: false,
    jump: 0,
    dash: undefined as Point | undefined,
    throw: 0,
  }
}

export function motion(p: Character, spawn: Point, perks: Build, canFly = p.genie || p.winged) {
  return {
    p,
    spawn,
    perks,
    canFly,
    flightTicks: Math.round(3 * hz * perks.flight),
    flaps: [] as number[],
    flapTicks: 0,
    wasUp: false,
    lift: 0,
    stick: neutral(),
    coyote: 0,
    jumping: -1,
    released: -1,
    glance: 0,
  }
}
export type Actor = ReturnType<typeof motion>

export function resetInput(a: Actor) {
  a.stick = neutral()
  a.flapTicks = 0
  a.wasUp = false
  if (a.p.out) a.flaps.length = 0
  a.p.epoch++
}

const axis = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) <= 1

export function accept({ p, stick, glance, canFly }: Actor, data: unknown) {
  if (p.out || !record(data) || data.epoch !== p.epoch) return
  const { seq, x, y, action, jumpHeld } = data
  if (
    typeof seq !== 'number' ||
    !Number.isSafeInteger(seq) ||
    seq <= 0 ||
    !axis(x) ||
    !axis(y) ||
    (jumpHeld !== undefined && typeof jumpHeld !== 'boolean') ||
    (action !== undefined &&
      !(action === 'jump' && !canFly) &&
      !(action === 'throw' && !p.genie) &&
      !(action === 'dash' && p.genie))
  )
    return
  // The reliable edge can arrive after newer, replaceable stick samples.
  if (seq > stick.seq) {
    stick.seq = seq
    stick.x = x
    stick.y = canFly ? y : 0
    stick.jumpHeld = jumpHeld ?? (action === 'jump' || stick.jumpHeld)
  }
  if (!action || seq <= stick.edge) return
  stick.edge = seq
  if (glance) return
  if (action === 'jump' && !p.dash && !stick.dash) stick.jump = 3
  if (action === 'throw' && p.carrying && !p.cooldown)
    stick.throw = Math.abs(x) > 0.1 ? Math.sign(x) : p.facing
  if (action === 'dash' && p.charges && !stick.dash) {
    const vertical = canFly ? y : 0
    const length = Math.hypot(x, vertical)
    stick.dash = p.grounded || length <= 0.1 ? { x: p.facing, y: 0 } : { x: x / length, y: vertical / length }
  }
}

function horizontal(a: Actor, limit: number, acceleration: number, drag: number) {
  const { p, stick, perks } = a
  if (a.glance) {
    p.vx *= 1 - 1 / hz
    return
  }
  const speed = p.winged && !p.grounded ? perks.airspeed : perks.speed
  const x = Math.abs(stick.x) <= 0.1 ? 0 : p.winged ? Math.sign(stick.x) : stick.x
  if (x) p.facing = Math.sign(x)
  const friction = p.vx * x > 0 ? 0 : p.vx * drag
  p.vx = clamp(p.vx + (x * acceleration * speed - friction) / hz, limit * speed)
}

export function run(a: Actor, scale: number, emit?: Emit) {
  const { p, stick, perks } = a
  const takeoff = (p.genie ? 28 : 14) * perks.jump
  horizontal(a, p.genie ? 12 : 7, p.genie ? 60 : 30, p.grounded ? 60 : 10.28)
  if (stick.jump && (p.grounded || a.coyote) && !a.glance) {
    p.vy = -takeoff
    a.jumping = 0
    a.released = -1
    a.coyote = stick.jump = 0
    p.grounded = false
    emit?.('jump')
  }
  if (stick.jump) stick.jump--
  let gravity = 56 * scale // Walking off an edge reduces gravity by 30%.
  if (a.jumping >= 0) {
    const t = a.jumping++ / hz
    gravity = 80 * scale
    if (!stick.jumpHeld && a.released < 0) a.released = t
    if (a.released < 0) {
      // Full thrust for the first 150 ms, then taper the gravity reduction.
      gravity -= t < 0.15 ? 100 : 32 * scale * Math.max(0, 1 - (t - 0.15) / 0.5)
    } else if (a.released < 0.06 && t === a.released) gravity += 200
    else if (a.released < 0.15 && a.released >= 0.06)
      gravity -= 20 * (1 - Math.sin((Math.min(1, (t - a.released) / 0.03) * Math.PI) / 2))
  }
  // Scale the ascent, including the jump cut, so the height follows the
  // wish directly. A faster takeoff alone would increase height quadratically.
  if (p.vy < 0 && a.jumping >= 0) gravity *= perks.jump
  p.vy = Math.max(-takeoff, Math.min(11.3, p.vy + gravity / hz))
}

// WarriorBrain runs the short ground launch before ClassicFlight. Each
// auto-flap adds an independent 0.3 s force, even when it overlaps another.
export function flyWorker(a: Actor, scale: number, emit?: Emit) {
  const { p, stick, perks, flaps } = a
  const up = stick.y < -0.1 && p.flight > 0 && !a.glance
  if (p.grounded) horizontal(a, 5.6, 10, 16)
  else horizontal(a, 6, 30, 2)

  if (p.grounded && up) {
    a.jumping = 0
    a.released = -1
  }
  if (!p.flight) flaps.length = 0
  if (!p.grounded) {
    for (let i = flaps.length - 1; i >= 0; i--) if (--flaps[i] === 0) flaps.splice(i, 1)
    // ShouldFlap checks the zero-based counter before incrementing. The
    // ground launch doesn't advance it. A fresh airborne press flaps now.
    const flap = up && (!a.wasUp || a.flapTicks % 8 === 0)
    a.flapTicks = up && a.wasUp ? a.flapTicks + 1 : 1
    if (flap) {
      if (flaps.length === 5) flaps.shift()
      flaps.push(18)
      emit?.('flap')
    }
  }
  a.wasUp = up
  // An intentional takeoff uses normal movement gravity until landing.
  // Stepping off a ledge uses the flight profile instead.
  const gravity = (p.grounded || a.jumping >= 0 ? 35 : 50) * scale
  if (!up) a.released = a.jumping
  const launch = a.jumping >= 0 && a.jumping < 3 && a.released < 0 ? 190 * perks.jump : 0
  if (a.jumping >= 0) a.jumping++
  const force = a.glance ? 0 : 60 * flaps.length
  const fall = p.vy >= 0 && !up ? perks.fall : 1
  a.lift = launch + force - gravity * fall
  p.vy = Math.max(-10 * perks.airspeed, Math.min(10 * perks.fall, p.vy - a.lift / hz))
}

export function moveQueen(a: Actor, scale: number, duration: number, emit?: Emit) {
  const { p, stick, perks } = a
  if (stick.dash && !p.dash) {
    p.charges--
    p.dashX = stick.dash.x
    p.dashY = stick.dash.y
    stick.dash = undefined
    p.dash = duration
    // A horizontal strike replaces jump momentum and cannot queue a later jump.
    stick.jump = 0
    a.jumping = -1
    emit?.('dash')
    if (p.dashX) p.facing = Math.sign(p.dashX)
  }
  if (p.dash) {
    p.vx = 16 * p.dashX
    p.vy = 16 * p.dashY
  } else if (!a.canFly) run(a, scale, emit)
  else if (!a.glance) {
    // Aim in two dimensions. Cap diagonal speed and brake when the stick centres.
    const speed = (6 * perks.speed) / Math.max(1, Math.hypot(stick.x, stick.y))
    const dx = stick.x * speed - p.vx,
      dy = stick.y * speed - p.vy
    const amount = Math.min(1, (30 * perks.speed) / hz / Math.hypot(dx, dy))
    p.vx += dx * amount
    p.vy += dy * amount
    if (stick.x) p.facing = Math.sign(stick.x)
  } else {
    horizontal(a, 6, 30, 2)
    p.vy = Math.min(10, p.vy + (35 * scale) / hz)
  }
}

export function travel(a: Actor, arena: Arena, dt: number) {
  const { p } = a
  const hit = move(arena, p, halfWidth(p), halfHeight(p), p.vx * dt, p.vy * dt)
  if (hit.wall) p.vx = 0
  if (hit.vertical) {
    if (p.winged && p.vy < 0) {
      const rebound = Math.min(4, -0.6 * p.vy)
      p.vy = Math.max(0, rebound - (0.6 * Math.max(0, a.lift)) / hz)
    } else {
      if (p.vy < 0) a.jumping = -1
      p.vy = 0
    }
  }
  return hit
}

export function land(a: Actor, arena: Arena, emit?: Emit) {
  const { p } = a
  const wasGrounded = p.grounded
  p.grounded = p.vy >= 0 && supported(arena, p, halfWidth(p), halfHeight(p))
  if (p.winged) {
    const total = a.flightTicks
    p.flight = p.grounded ? 1 : Math.max(0, Math.round(p.flight * total) - 1) / total
  }
  if (p.grounded) {
    a.flaps.length = 0
    if (!wasGrounded) emit?.('land')
    a.jumping = -1
    a.coyote = 0
    p.vy = 0
  } else if (wasGrounded) {
    if (a.canFly && p.vy < 0 && !p.dash) emit?.('flap')
    a.coyote = 3
  } else if (a.coyote) a.coyote--
}
