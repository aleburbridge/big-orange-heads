import type { Round, Side } from '../../types'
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
type Runner = Stride & {
  xp: number
  shatter: number
  recovering: number
  fall?: { tick: number; x: number; distance: number }
  hit: 'arrow' | 'lava' | 'stream' | 'anvil' | null
  epoch: number
}
// Keep missed orbs visible as they pass the camera. Only the last three
// rows can still be in view behind the cat.
export const trailBehind = 3
export const trailTicks = 6
export type Frame = Runner & {
  genie: boolean
  reach: number
  trail?: Stride
  humans?: (Stride & { recovering: number })[]
  collected: number[]
  seed: number
  tick: number
  winner?: Side
  first?: string
  won: boolean
  ending: number
}

// A phone may interpolate a few display ticks between snapshots. Only the host
// tests collisions, awards pickups and decides when the race has finished.
export function move(p: Runner) {
  if (p.shatter) p.shatter--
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
  const seats = round.players.map(({ id, name, stats }) => {
    const genie = id === round.genieId
    const strength = Math.max(0, stats.strength - round.options.startingStats.strength)
    const base = c.blocksPerSecond + (genie ? c.extraSpeedPerHuman * (round.players.length - 1) : 0)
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
      genie,
      base,
      runner,
      reach: Math.min(0.45, 0.3 + strength * c.pickupRangePerStrength),
      nextOrb: 0,
      collected: [] as number[],
      nextVolley: 0,
      seq: -1,
    }
  })
  type Seat = (typeof seats)[number]
  let tick = 0,
    ending = 0
  let leaders: Seat[] = []
  let winner: Side | undefined

  // Retain only the Genie's public movement for a short afterimage. A
  // reconnect sees the same trail as a phone that was present at the start.
  const tracks: Stride[] = []
  function stride({ lane, x, distance, speed, jump, roll }: Runner): Stride {
    return { lane, x, distance, speed, jump, roll }
  }
  function recordStride(p: Runner) {
    if (p.recovering) {
      tracks.length = 0
      return
    }
    tracks.push(stride(p))
    if (tracks.length > trailTicks + 1) tracks.shift()
  }

  function frame(seat: Seat): Frame {
    return {
      ...seat.runner,
      genie: seat.genie,
      reach: seat.reach,
      trail: !seat.genie && !winner && tracks.length > trailTicks ? { ...tracks[0] } : undefined,
      humans:
        seat.genie && tick >= introTicks && !winner
          ? seats
              .filter((s) => !s.genie)
              .map(({ runner }) => ({ ...stride(runner), recovering: runner.recovering }))
          : undefined,
      fall: seat.runner.fall && { ...seat.runner.fall },
      collected: seat.collected.slice(),
      seed,
      tick,
      winner,
      ending,
      first: leaders.length > 1 ? 'Humans' : leaders[0]?.name,
      won: leaders.includes(seat),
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
    const drop = course.anvils.find((a) => before < a.z && p.distance >= a.z)
    if (drop) {
      p.shatter = shatterTicks
      if (lane === drop.lane) hit(seat, 'anvil')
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
    if (winner) {
      if (ending < endTicks) ending++
      return
    }
    if (++tick <= introTicks) return
    // Resolve everyone on this tick before locking the side. Compare the actual
    // crossing fraction so roster order cannot decide a close finish.
    let best = Infinity
    const arrivals: Seat[] = []
    for (const seat of seats) {
      const fraction = run(seat)
      if (seat.genie) recordStride(seat.runner)
      if (fraction === undefined || fraction > best) continue
      if (fraction < best) arrivals.length = 0
      best = fraction
      arrivals.push(seat)
    }
    if (!arrivals.length) return
    const genie = arrivals.find((p) => p.genie)
    const humans = arrivals.filter((p) => !p.genie)
    // Teammates crossing together share the finish. Only a tie between sides needs a draw.
    if (genie && (!humans.length || round.random() < 0.5)) {
      leaders = [genie]
      winner = 'genie'
    } else {
      leaders = humans
      winner = 'humans'
    }
  }

  function input(id: string, message: unknown) {
    if (winner || tick < introTicks || !record(message)) return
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
    get first() {
      return leaders[0]
    },
    get tied() {
      return leaders.length > 1
    },
    get winner() {
      return winner
    },
    get ending() {
      return ending
    },
  }
}
