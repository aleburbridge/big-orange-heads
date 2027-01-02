import { attackSeconds } from '../../showdown/types'
import type { Round } from '../../types'
import { record } from '../shared'
import { createCourse, finish } from './course'

export const hz = 60
export const introTicks = 144
export const endTicks = 288
export const jumpTicks = 48
export const rollTicks = 39
export const recoveryTicks = 42
export const respawnTicks = 2 * hz
export const shatterTicks = 28
export const warningTicks = 1.5 * hz
export const laneNames = ['Left', 'Center', 'Right'] as const
const laneTicks = 9

// Above the original course speed limit, finish each action over the same
// number of blocks. Even a late roll can end before the next required jump.
export function actionRate(speed: number) {
  return speed > 10.5 ? speed / 10.5 : 1
}

// Level 1 costs 7 orbs, then 9, 11, ... . Reaching level n costs n² + 6n in total.
// Even a perfect 329-orb run only reaches level 15.
export function experience(xp: number) {
  const level = Math.floor(Math.sqrt(xp + 9) - 3)
  const earned = xp - level * (level + 6)
  return { level, progress: earned / (7 + 2 * level) }
}

export type Swipe = 'left' | 'right' | 'up' | 'down'
export type Stride = {
  lane: number
  x: number
  distance: number
  speed: number
  jump: number
  roll: number
}
export type Ghost = Stride & {
  recovering: number
  fall?: { tick: number; x: number; distance: number }
}
type Runner = Ghost & {
  xp: number
  shatter: number
  shatterAt?: number
  hit: 'arrow' | 'lava' | 'stream' | 'anvil' | null
  epoch: number
}
// Keep missed orbs visible as they pass the camera. Only the last three
// rows can still be in view behind the cat.
export const trailBehind = 3
export type Frame = Runner & {
  ghosts: Ghost[]
  reach: number
  collected: number[]
  seed: number
  tick: number
  winner?: string
  anvil?: { lane: number; impact: number }
  first?: string
  won: boolean
  ending: number
}

// A phone may interpolate a few display ticks between snapshots. Only the host
// tests collisions, awards pickups and decides when the race has finished.
export function move(p: Runner | Ghost) {
  if ('shatter' in p && p.shatter && --p.shatter === 0) p.shatterAt = undefined
  if (p.recovering) {
    if (--p.recovering === 0) p.fall = undefined
    return
  }
  advanceStride(p)
}

export function advanceStride(p: Stride) {
  const rate = actionRate(p.speed)
  const step = rate / laneTicks
  p.x += Math.max(-step, Math.min(step, p.lane - p.x))
  p.distance += p.speed / hz
  p.jump = Math.max(0, p.jump - rate)
  p.roll = Math.max(0, p.roll - rate)
}

export function createRace(round: Pick<Round, 'options' | 'players' | 'genieId' | 'random'>) {
  const seed = Math.floor(round.random() * 2 ** 32)
  const course = createCourse(seed)
  const c = round.options.minigames.templeRun
  const seats = round.players
    .filter((p) => p.id !== round.genieId)
    .map(({ id, name }) => {
      const base = c.blocksPerSecond
      const runner: Runner = {
        lane: 0,
        x: 0,
        xp: 0,
        speed: base,
        distance: 0,
        jump: 0,
        roll: 0,
        hit: null,
        shatter: 0,
        recovering: 0,
        epoch: 0,
      }
      return {
        id,
        name,
        base,
        runner,
        reach: 0.3,
        nextOrb: 0,
        collected: [] as number[],
        nextVolley: 0,
        seq: -1,
      }
    })
  type Seat = (typeof seats)[number]
  let tick = 0,
    ending = 0
  let first: Seat | undefined
  let next = attackSeconds * hz,
    genieEpoch = 0,
    sequence = -1
  // All runners share the lane and deadline. Each camera projects the drop
  // relative to that runner, regardless of how far apart the runners are.
  let drop: Frame['anvil']
  function genieFrame() {
    return {
      epoch: genieEpoch,
      tick,
      cooldown: Math.max(0, (next - tick) / hz),
      dropping: drop && tick < drop.impact && !first ? drop.lane : undefined,
      runners: seats.map(({ id, name, runner }) => ({
        id,
        name,
        distance: runner.distance,
        lane: Math.round(runner.x),
      })),
      finished: !!first,
    }
  }
  function resetGenie() {
    genieEpoch++
    sequence = -1
  }
  function frame(seat: Seat): Frame {
    // Share only motion. Never attach another seat's controls or private frame.
    const ghosts: Ghost[] = []
    if (tick >= introTicks && !first) {
      for (const rival of seats) {
        if (rival === seat) continue
        const { distance, x, lane, speed, jump, roll, recovering, fall } = rival.runner
        ghosts.push({ distance, x, lane, speed, jump, roll, recovering, fall: fall && { ...fall } })
      }
    }
    return {
      ...seat.runner,
      ghosts,
      reach: seat.reach,
      anvil: drop && { ...drop },
      fall: seat.runner.fall && { ...seat.runner.fall },
      collected: seat.collected.slice(),
      seed,
      tick,
      winner: first?.id,
      ending,
      first: first?.name,
      won: seat === first,
    }
  }

  function hit(seat: Seat, kind: Runner['hit']) {
    const p = seat.runner
    p.hit = kind
    p.recovering = kind === 'lava' || kind === 'stream' ? respawnTicks : recoveryTicks
    p.jump = p.roll = 0
  }

  function run(seat: Seat) {
    const p = seat.runner
    const before = p.distance
    move(p)
    if (drop?.impact === tick) {
      p.shatter = shatterTicks
      p.shatterAt = p.distance
      if (!p.recovering && !p.roll && Math.round(p.x) === drop.lane) hit(seat, 'anvil')
    }
    if (p.distance === before) return
    const row = Math.round(p.distance)
    const lane = Math.round(p.x)
    if (p.distance >= course.volleys[seat.nextVolley]) {
      seat.nextVolley++
      if (!p.roll) hit(seat, 'arrow')
    }
    if (!course.floorAt(row, lane) && !p.jump) {
      hit(seat, course.streamAt(row) ? 'stream' : 'lava')
      // The two seconds include the glide to the first solid row. Keep the
      // impact position so a late snapshot can still draw the whole journey.
      p.fall = { tick, x: p.x, distance: p.distance }
      const landing = course.respawn(row, lane)
      if (landing.row > row) p.distance = landing.row - 0.25
      p.lane = p.x = landing.lane
      while (course.orbs[seat.nextOrb]?.z <= p.distance) seat.nextOrb++
      return
    }
    const orb = course.orbs[seat.nextOrb]
    if (orb && p.distance >= orb.z) {
      seat.nextOrb++
      if (!p.recovering && Math.abs(orb.lane - p.x) <= seat.reach) {
        seat.collected.push(orb.z)
        if (seat.collected.length > trailBehind) seat.collected.shift()
        p.xp++
        p.speed = seat.base * (1 + c.speedPerLevel) ** experience(p.xp).level
      }
    }
    if (p.distance >= finish) {
      const fraction = (finish - before) / (p.distance - before)
      p.distance = finish
      return fraction
    }
  }

  function step() {
    if (first) {
      if (ending < endTicks) ending++
      return
    }
    if (++tick <= introTicks) return
    if (drop && tick > drop.impact + shatterTicks) drop = undefined
    // Resolve every arrival on this tick. Compare the actual
    // crossing fraction so roster order cannot decide a close finish.
    let best = Infinity
    const arrivals: Seat[] = []
    for (const seat of seats) {
      const fraction = run(seat)
      if (fraction === undefined || fraction > best) continue
      if (fraction < best) arrivals.length = 0
      best = fraction
      arrivals.push(seat)
    }
    if (!arrivals.length) return
    first = arrivals.length === 1 ? arrivals[0] : arrivals[Math.floor(round.random() * arrivals.length)]
  }
  function input(id: string, message: unknown) {
    if (first || tick < introTicks || !record(message)) return
    if (round.genieId && id === round.genieId) {
      const { lane } = message
      if (
        (lane !== -1 && lane !== 0 && lane !== 1) ||
        message.epoch !== genieEpoch ||
        typeof message.seq !== 'number' ||
        !Number.isSafeInteger(message.seq) ||
        message.seq <= sequence
      )
        return
      sequence = message.seq
      if (tick < next) return
      next = tick + attackSeconds * hz
      drop = { lane, impact: tick + warningTicks }
      return drop
    }
    const seat = seats.find((p) => p.id === id)
    if (!seat) return
    const p = seat.runner
    const { epoch, seq, swipe } = message
    if (epoch !== p.epoch || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq <= seat.seq) return
    if (swipe !== 'left' && swipe !== 'right' && swipe !== 'up' && swipe !== 'down') return
    seat.seq = seq
    if (p.recovering) return
    if (swipe === 'left' || swipe === 'right') {
      p.lane = Math.max(-1, Math.min(1, p.lane + (swipe === 'left' ? -1 : 1)))
    } else if (swipe === 'up' && !p.jump && !p.roll) p.jump = jumpTicks
    else if (swipe === 'down' && !p.roll) {
      p.jump = 0
      p.roll = rollTicks
    }
  }

  function reset(seat: Seat) {
    seat.runner.epoch++
    seat.seq = -1
  }
  return {
    course,
    seats,
    frame,
    step,
    input,
    reset,
    get tick() {
      return tick
    },
    genieFrame,
    resetGenie,
    get first() {
      return first
    },
    get winner() {
      return first?.id
    },
    get ending() {
      return ending
    },
  }
}
