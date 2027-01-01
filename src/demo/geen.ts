import { throwVelocity } from '../arcade/geen/berries'
import { findSlot, hiveSlots, snapDistanceSquared } from '../arcade/geen/hive'
import { arenaFor } from '../arcade/geen/maps'
import {
  accelerateBall,
  across,
  berryRadius,
  hz,
  moveBall,
  queenHeight,
  visible,
  workerHeight,
  warriorHeight,
} from '../arcade/geen/physics'
import type { Arena, Control, Frame, Point, Rect } from '../arcade/geen/types'
import { twistRules } from '../arcade/geen/wishes'

type Player = Frame['players'][number]
type Hop = { from: Rect; to: Rect; launch: number; land: number; jump: boolean }

// Connect neighbouring ledges with a running jump, and reverse the route by
// walking off the edge. The continuous floor can approach from either side.
function routes({ width, platforms }: Arena) {
  const [floor, ...ledges] = platforms
  const hops: Hop[] = []
  for (const from of platforms) {
    for (const to of ledges) {
      const rise = from.y - to.y
      if (rise < 0 || rise > 3.2 || from === to) continue
      for (const sign of [-1, 1]) {
        const edge = sign > 0 ? to.x : to.x + to.w
        const end = sign > 0 ? from.x + from.w : from.x
        const gap = from === floor ? 2.6 : sign * across(edge - end, width)
        if (gap < 0.5 || gap > 2.8) continue
        const launch = edge - sign * 2.8
        // Avoid a take-off point tucked under a shelf on the other side of the seam.
        if (
          from !== floor ||
          !ledges.some(
            (r) => from.y - r.y < 4 && Math.abs(across(r.x + r.w / 2 - launch, width)) < r.w / 2 + 0.9,
          )
        )
          hops.push({ from, to, launch, land: edge + sign, jump: true })
        if (rise > 0)
          hops.push({ from: to, to: from, launch: edge, land: edge - sign * (gap + 0.5), jump: false })
      }
    }
  }

  // Build shortest routes once. Keep all equivalent choices to allow a
  // Worker on the ground to take the nearer approach.
  const choices = new Map<Rect, Map<Rect, Hop[]>>()
  for (const goal of platforms) {
    const next = new Map<Rect, Hop[]>([[goal, []]])
    const remaining = new Set(platforms)
    remaining.delete(goal)
    while (remaining.size) {
      const layer = hops.filter((h) => remaining.has(h.from) && next.has(h.to))
      if (!layer.length) break
      for (const h of layer) {
        remaining.delete(h.from)
        if (!next.has(h.from)) next.set(h.from, [])
        next.get(h.from)!.push(h)
      }
    }
    choices.set(goal, next)
  }
  return choices
}

function support(a: Arena, p: Point) {
  let best = a.platforms[0]
  for (const r of a.platforms) {
    if (r.y >= p.y && r.y < best.y && p.x >= r.x - 0.28 && p.x <= r.x + r.w + 0.28) best = r
  }
  return best
}

// Estimate a direct shot from the phone's last sample. Allow some room for
// movement between the snapshot and release by aiming inside the snap radius.
function clearShot(arena: Arena, f: Frame, me: Player) {
  const direction = me.facing
  const b = {
    x: me.x + 0.2 * direction * me.size,
    y: me.y - 0.9 * me.size,
    ...throwVelocity(me, direction, 1, -1),
  }
  const { gravity } = twistRules(f.twist)
  const holes = hiveSlots(arena.hive, f.goal)
  const aimDistanceSquared = snapDistanceSquared / 2
  for (let tick = 0; tick < hz; tick++) {
    accelerateBall(arena, b, berryRadius, gravity)
    moveBall(arena, b, berryRadius, 1 / hz)
    if (b.vx * direction <= 0 || b.y > arena.hive.y + arena.hive.h) break
    if (findSlot(holes, f.filled, b, arena.width, aimDistanceSquared) >= 0) return true
  }
  return false
}

function hunt(a: Arena, f: Frame, queen: Player, random: () => number): Omit<Control, 'seq' | 'epoch'> {
  const dx = (p: Point) => across(p.x - queen.x, a.width)
  const dy = (p: Point) => p.y - queen.y
  const cost = (p: Player) =>
    Math.hypot(dx(p), dy(p)) + (visible(a, queen, p) ? 0 : 4) - (p.carrying ? 1.5 : 0)
  const target = f.players
    .filter((p) => !p.genie && !p.out && !p.protection)
    .sort((a, b) => cost(a) - cost(b))[0]
  if (!target) return { x: 0, y: 0 }
  let x = dx(target),
    y = dy(target)
  let action: Control['action']
  if (visible(a, queen, target)) {
    const distance = Math.hypot(x, y)
    const lead = Math.min(0.2, distance / 16) * (0.5 + random())
    x += target.vx * lead
    y += target.vy * lead * 0.6
    const canAim = !queen.grounded || (x * queen.facing > 0 && Math.abs(y) < 1.15)
    if (canAim && queen.charges && !queen.dash && distance < 4.6) action = 'dash'
  } else {
    // Round the end of the nearest intervening shelf.
    const block = a.platforms
      .filter((r) => {
        if (r.y < Math.min(queen.y, target.y) || r.y > Math.max(queen.y, target.y)) return false
        const at = queen.x + (x * (r.y - queen.y)) / y
        return Math.abs(across(r.x + r.w / 2 - at, a.width)) < r.w / 2
      })
      .sort((a, b) => Math.abs(dy(a)) - Math.abs(dy(b)))[0]
    if (block) {
      const middle = dx(block) + block.w / 2
      x = middle + Math.sign(x - 2 * middle || 1) * (block.w / 2 + 0.85)
      y = dy(block) - Math.sign(y) * 1.2 + block.h / 2
    }
  }
  const length = Math.hypot(x, y) || 1
  return { x: x / length, y: y / length, action }
}

// Only static terrain is shared across controller instances.
const courses = new Map<number, { arena: Arena; paths: ReturnType<typeof routes> }>()
function courseFor(seats: number) {
  const cached = courses.get(seats)
  if (cached) return cached
  const arena = arenaFor(seats)
  const course = { arena, paths: routes(arena) }
  courses.set(seats, course)
  return course
}

// Airborne runners finish the jump they started. Keep the landing point local
// to this controller and clear it on a fresh round or input epoch.
export function geenBot(random = Math.random) {
  let landing: number | undefined
  let landingHeight = 0
  let epoch = -1
  return (f: Frame, step: number): Control | undefined => {
    const me = f.players[f.self]
    const { arena, paths } = courseFor(f.players.length)
    if (!step || epoch !== f.epoch || me.grounded) landing = undefined
    epoch = f.epoch
    if (f.winner || me.out) return
    const packet = { epoch, seq: step + 1 }
    if (me.genie && f.twist !== 'grounded') return { ...packet, ...hunt(arena, f, me, random) }

    const dx = (p: Point) => across(p.x - me.x, arena.width)
    const walk = (x: number, action?: Control['action']): Control => {
      if (me.winged)
        return {
          ...packet,
          x: Math.sign(x),
          y: action === 'jump' ? -1 : 0,
          action: action === 'throw' ? action : undefined,
        }
      return {
        ...packet,
        x: Math.sign(x),
        y: 0,
        jumpHeld: true,
        action,
      }
    }
    function approach(goal: Point) {
      if (landing !== undefined) {
        const gap = across(landing - me.x, arena.width)
        const climb = me.winged && me.y > landingHeight && me.flight > 0
        return walk(Math.abs(gap) < 0.45 ? 0 : gap, climb ? 'jump' : undefined)
      }
      const here = support(arena, {
        x: me.x,
        y: me.y + (me.size * (me.genie ? queenHeight : me.winged ? warriorHeight : workerHeight)) / 2 - 0.05,
      })
      const options = paths.get(support(arena, goal))?.get(here)
      if (!options?.length || !me.grounded) return walk(dx(goal))
      const distance = (h: Hop) => Math.abs(across(h.launch - me.x, arena.width))
      const hop = options.reduce((a, b) => (distance(a) < distance(b) ? a : b))
      const dir = Math.sign(hop.land - hop.launch)
      const offset = across(hop.launch - me.x, arena.width)
      if (hop.jump && Math.abs(offset) > (me.genie ? 1 : 0.65)) return walk(offset)
      // Brake before reversing at high speed under a low ceiling.
      if (me.genie && hop.jump && me.vx * dir < -6) return walk(dir)
      landing = hop.land
      landingHeight = hop.to.y - (me.size * warriorHeight) / 2 - 0.35
      return walk(dir, hop.jump ? 'jump' : undefined)
    }
    if (me.genie) {
      // Grounded dashes hold a single height, even in midair. Take an open
      // horizontal shot first. Otherwise pursue a carrier using the ledges.
      const live = f.players.filter((p) => !p.genie && !p.out && !p.protection)
      const cost = (p: Player) => Math.abs(dx(p)) + 1.5 * Math.abs(p.y - me.y) - (p.carrying ? 2 : 0)
      live.sort((a, b) => cost(a) - cost(b))
      if (!live.length) return walk(0)
      if (!me.dash && me.charges) {
        const y = me.y + (queenHeight * me.size) / 2 - 0.01
        const strike = live.find(
          (p) =>
            Math.abs(p.y - me.y) < 1.15 &&
            Math.abs(dx(p)) < 4.9 &&
            visible(arena, me, p) &&
            visible(arena, { x: me.x, y }, { x: p.x, y }),
        )
        if (strike) {
          const direction = Math.sign(dx(strike)) || me.facing
          return walk(direction, me.grounded && direction !== me.facing ? undefined : 'dash')
        }
      }
      return approach(live[0])
    }
    const { hive } = arena
    let goal: Point = { x: hive.x + hive.w / 2, y: hive.y + hive.h / 2 }
    if (me.carrying) {
      const toward = dx(goal)
      if (
        !me.cooldown &&
        toward * me.facing > 0 &&
        Math.abs(toward) < 9 &&
        Math.abs(me.y - goal.y - 1) < 1.4 &&
        Math.abs(me.vy) < 4 &&
        visible(arena, me, goal) &&
        clearShot(arena, f, me)
      )
        return walk(toward, 'throw')
    } else {
      let best = Infinity
      for (const b of f.berries) {
        const distance = Math.hypot(dx(b), b.y - me.y)
        const taken = f.players.some(
          (p) =>
            !p.genie &&
            !p.out &&
            !p.carrying &&
            Math.hypot(across(b.x - p.x, arena.width), b.y - p.y) + 0.1 < distance,
        )
        const cost = distance + (taken ? 6 : 0) + Math.max(0, me.y - b.y) * 0.25
        if (cost < best) {
          best = cost
          goal = b
        }
      }
    }
    // Duck the next dash with a jump or, when there is time, meet it with
    // a berry. Always prefer a clear shot at the hive.
    const queen = f.players.find((p) => p.genie)!
    if (
      !me.protection &&
      queen.charges &&
      Math.hypot(dx(queen), queen.y - me.y) < 5 &&
      visible(arena, me, queen)
    ) {
      if (
        me.carrying &&
        !me.cooldown &&
        dx(queen) * me.facing > 0 &&
        Math.abs(me.y - 0.9 * me.size - queen.y) < 0.7 &&
        Math.abs(me.vy) < 3
      )
        return walk(dx(queen), 'throw')
      if (me.grounded && Math.hypot(queen.vx, queen.vy) > 0.5 && Math.abs(queen.y - me.y) < 1.6)
        return walk(-dx(queen), 'jump')
    }
    return approach(goal)
  }
}
