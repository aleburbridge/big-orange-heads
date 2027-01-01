import type { Emit } from './events'
import { findSlot, hiveSlots } from './hive'
import {
  accelerateBall,
  across,
  berryRadius as radius,
  blastRadius,
  blastTicks,
  bombFuse,
  bombRadius,
  clamp,
  clearBall,
  collide,
  contact,
  halfHeight,
  halfWidth,
  hz,
  pull,
  sweepBall,
  moveBall,
  supported,
  visible,
  wrap,
} from './physics'
import type { Actor } from './motion'
import type { twistRules } from './wishes'
import type { Body, Build, Field, Point, Setup } from './types'

type Berry = Field['berries'][number]
export const berriesDeposited = 'Berries Deposited'
const normalSpeed = 20
const launchSpeed = 36
const angle = (13 * Math.PI) / 180

export function throwVelocity(p: Body, direction: number, speed: number, jumping: number) {
  const jumpTime = Math.max(0, jumping - 1) / hz
  const maxLift = jumping < 0 ? 99 : 9 + 90 * Math.min(1, Math.max(0, (jumpTime - 0.05) / 0.2))
  return {
    vx: 11 * speed * Math.cos(angle) * direction + 0.75 * p.vx,
    vy: Math.max(-maxLift, -11 * speed * Math.sin(angle) + 0.75 * p.vy),
  }
}

export function berryPhysics(
  state: Field,
  actors: Actor[],
  queen: Actor,
  round: Setup,
  rules: ReturnType<typeof twistRules>,
  emit?: Emit,
) {
  const { arena, berries, bombs, blasts } = state
  // Both kinds of credit stay on the host. Only throws can earn Bullseye.
  const throws = new WeakMap<Berry, Actor>()
  const kicks = new WeakMap<Berry, Build>()
  // Hive credit survives drops, ricochets and the expiry of a throw's hit credit.
  const lastWorker = new WeakMap<Berry, string>()
  const launched = new Set<Berry>()
  const hits = new Set<Actor>()

  // Allow the full launch and one full rebound even in Pinball, but bound
  // repeated high-energy ricochets between two walls.
  function reboundLimit(speed: number, bounce: number) {
    return normalSpeed * speed * Math.max(1, rules.bounce * bounce)
  }
  function limitFor(b: Berry) {
    if (b.burning) return launchSpeed
    const kick = kicks.get(b)
    if (kick) return reboundLimit(kick.kickSpeed, kick.kickBounce)
    const thrown = throws.get(b)?.perks
    return thrown ? reboundLimit(thrown.throwSpeed, thrown.throwBounce) : normalSpeed
  }
  const speedLimit = Math.max(
    queen.perks.fireball ? launchSpeed : normalSpeed,
    ...actors.map(({ perks }) =>
      Math.max(
        reboundLimit(perks.kickSpeed, perks.kickBounce),
        reboundLimit(perks.throwSpeed, perks.throwBounce),
      ),
    ),
  )

  // A shrunken Worker or a Queen against a wall can be narrower than
  // the object being released. Keep its centre clear of the side face.
  function place(b: Point, at: Point, r: number) {
    b.x = at.x
    b.y = at.y
    if (clearBall(arena, b, r)) return
    for (const slab of arena.platforms) {
      if (b.y + r <= slab.y || b.y - r >= slab.y + slab.h) continue
      const dx = across(b.x - slab.x - slab.w / 2, arena.width)
      const depth = slab.w / 2 + r - Math.abs(dx)
      if (depth > 0) b.x = wrap(b.x + Math.sign(dx) * depth, arena.width)
    }
  }

  function hold(b: Berry, { p }: Actor, facing = p.facing) {
    b.carrier = p.id
    lastWorker.set(b, p.id)
    p.carrying = true
    place(b, p, radius)
    b.vx = p.vx
    b.vy = p.vy
    sweepBall(arena, b, radius, 0.2 * facing * p.size, -0.9 * p.size)
    throws.delete(b)
    kicks.delete(b)
  }

  function release(a: Actor, direction = 0) {
    const { p, perks } = a
    const b = berries.find((b) => b.carrier === p.id)
    if (!b) return
    hold(b, a, direction || p.facing)
    if (direction) {
      // A blocked hand keeps the berry. No cooldown or projectile through stone.
      if (
        across(b.x - p.x, arena.width) * direction < 0.2 * p.size - 1e-8 ||
        p.y - b.y < 0.9 * p.size - 1e-8 ||
        !clearBall(arena, b, radius) ||
        !visible(arena, p, b)
      )
        return
      Object.assign(b, throwVelocity(p, direction, perks.throwSpeed, a.jumping))
      p.cooldown = hz * rules.cooldown - 1
      throws.set(b, a)
      emit?.('throw')
    }
    delete b.carrier
    p.carrying = false
  }

  function score(b: Berry) {
    const { hive } = arena
    const center = { x: hive.x + hive.w / 2, y: hive.y + hive.h / 2 }
    if (!contact(arena, b, radius, center, hive.w / 2, hive.h / 2)) return false
    // Carrying into the hive fills the nearest vacancy. A free berry must
    // reach the centre of a specific open hole, even after a kick or bounce.
    const slot = findSlot(
      hiveSlots(hive, state.goal),
      state.filled,
      b,
      arena.width,
      b.carrier === undefined ? undefined : Infinity,
    )
    if (slot < 0) return false
    if (b.carrier !== undefined) actors.find((a) => a.p.id === b.carrier)!.p.carrying = false
    const worker = lastWorker.get(b)
    if (worker !== undefined) round.adjustIq(worker, 2, berriesDeposited)
    state.filled.push(slot)
    emit?.('score')
    return true
  }

  function interact(b: Berry) {
    const q = queen.p
    if (
      q.dash &&
      queen.perks.fireball &&
      !launched.has(b) &&
      contact(arena, b, radius, q, halfWidth(q), halfHeight(q)) &&
      visible(arena, q, b)
    ) {
      launched.add(b)
      throws.delete(b)
      kicks.delete(b)
      b.vx = launchSpeed * q.dashX
      b.vy = launchSpeed * q.dashY
      b.burning = true
      emit?.('kick')
      return
    }
    if (b.burning && Math.hypot(b.vx, b.vy) <= normalSpeed) delete b.burning
    const thrower = throws.get(b)
    let target: Actor | undefined,
      nearest = Infinity,
      ties = 0
    for (const a of actors) {
      const { p } = a
      if (p.out || (thrower === a && p.cooldown)) continue
      if (b.burning && (p.genie || p.protection || hits.has(a))) continue
      if (!contact(arena, b, radius, p, halfWidth(p), halfHeight(p))) continue
      const distance = Math.hypot(across(p.x - b.x, arena.width), p.y - b.y)
      if (distance > nearest) continue
      if (distance < nearest) ties = 0
      nearest = distance
      if (++ties === 1 || round.random() < 1 / ties) target = a
    }
    if (!target) return
    const { p } = target
    if (b.burning) {
      hits.add(target)
      delete b.burning
      b.vx = b.vy = 0
      return
    }
    if (!p.genie && !p.carrying) {
      hold(b, target)
      emit?.('pickup')
      return
    }
    const n = contact(arena, b, radius, p, halfWidth(p), halfHeight(p))!
    const closing = (b.vx - p.vx) * n.x + (b.vy - p.vy) * n.y
    const kick = kicks.get(b)
    const power = thrower?.perks.power ?? (p.genie && kick?.kickPower)
    if (closing > 0 && power) {
      // Restitution 1.4, mass 60 against a player of mass 100.
      const force = 0.9 * closing * (p.genie ? power * target.perks.resistance : 1)
      const limit = normalSpeed * power * (thrower?.perks.throwSpeed ?? 1)
      p.vx = clamp(p.vx + force * n.x, limit)
      p.vy = clamp(p.vy + force * n.y, limit)
      b.vx -= 1.5 * closing * n.x
      b.vy -= 1.5 * closing * n.y
      target.glance = 21
      emit?.('hit')
      throws.delete(b)
      kicks.delete(b)
      if (p.genie && thrower?.perks.hitIq) round.adjustIq(thrower.p.id, thrower.perks.hitIq, 'Bullseye')
    } else if (closing > 0) {
      b.vx -= 2 * closing * n.x
      b.vy -= 2 * closing * n.y
      kicks.delete(b)
      if (p.grounded && supported(arena, b, 0, radius)) {
        b.vy -= 5
        if (!p.genie) {
          lastWorker.set(b, p.id)
          kicks.set(b, target.perks)
          b.vx *= target.perks.kickSpeed
          b.vy *= target.perks.kickSpeed
        }
        emit?.('kick')
      }
    }
    const limit = limitFor(b)
    b.vx = clamp(b.vx, limit)
    b.vy = clamp(b.vy, limit)
    sweepBall(arena, b, radius, -n.x * n.depth, -n.y * n.depth)
  }

  function bomb(at: Point, large: boolean) {
    const b = { x: at.x, y: at.y, vx: 0, vy: 0, fuse: bombFuse, large }
    place(b, at, bombRadius)
    bombs.push(b)
  }

  function begin() {
    for (let i = blasts.length - 1; i >= 0; i--) if (++blasts[i].age >= blastTicks) blasts.splice(i, 1)
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i]
      if (--bomb.fuse > 0) continue
      bombs.splice(i, 1)
      blasts.push({ x: bomb.x, y: bomb.y, age: 0 })
      emit?.('bomb')
      for (const b of berries) {
        if (b.carrier !== undefined) continue
        const dx = across(b.x - bomb.x, arena.width),
          dy = b.y - bomb.y
        const d = Math.hypot(dx, dy)
        if (d >= blastRadius) continue
        const impulse = 20 * (1 - d / blastRadius)
        b.vx += impulse * (d ? dx / d : 0)
        b.vy += impulse * (d ? dy / d : -1)
      }
    }
    for (const bomb of bombs) accelerateBall(arena, bomb, bombRadius, rules.gravity)
    // Sample the launch position before the first movement slice. A berry
    // released inside a hole can otherwise leave it before the next check.
    for (let i = berries.length - 1; i >= 0 && state.score < state.goal; i--) {
      const b = berries[i]
      if (b.carrier !== undefined) continue
      if (score(b)) {
        berries.splice(i, 1)
        continue
      }
      if (Math.hypot(b.vx, b.vy) < 5) {
        throws.delete(b)
        kicks.delete(b)
      }
      if (queen.perks.orbit) pull(arena, queen.p, b, queen.perks.orbit)
      accelerateBall(arena, b, radius, rules.gravity, limitFor(b))
    }
  }

  function advance(dt: number) {
    hits.clear()
    for (const bomb of bombs) moveBall(arena, bomb, bombRadius, dt)
    // Move all bodies before pair contacts so both sides use the same instant.
    for (const b of berries) {
      if (b.carrier !== undefined)
        hold(
          b,
          actors.find((a) => a.p.id === b.carrier)!,
        )
      else {
        const bounce = kicks.get(b)?.kickBounce ?? throws.get(b)?.perks.throwBounce ?? 1
        moveBall(arena, b, radius, dt, rules.bounce * bounce, emit, limitFor(b))
      }
    }
    for (let i = berries.length - 1; i >= 0 && state.score < state.goal; i--) {
      const b = berries[i]
      if (score(b)) {
        berries.splice(i, 1)
        continue
      }
      if (b.carrier === undefined) {
        for (const bomb of bombs) collide(arena, b, radius, bomb, bombRadius)
        for (let j = 0; j < i; j++) {
          const other = berries[j]
          if (other.carrier === undefined) collide(arena, b, radius, other, radius)
        }
        interact(b)
        if (score(b)) berries.splice(i, 1)
      }
    }
    return hits
  }
  return { begin, advance, bomb, release, speedLimit, endDash: () => launched.clear() }
}
