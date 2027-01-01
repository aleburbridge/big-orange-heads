import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createCourse, finish } from './course'
import { markerPose, respawn } from './respawn'
import {
  createRace,
  endTicks,
  experience,
  hz,
  introTicks,
  jumpTicks,
  actionRate,
  move,
  recoveryTicks,
  respawnTicks,
  rollTicks,
  trailTicks,
} from './match'

function setup(count = 4, roll = 0.13) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: 'Runner ' + i,
    hasOrangeHead: false,
    stats: { ...defaults.startingStats },
  }))
  const options = structuredClone(defaults)
  return { players, options, genieId: '0', random: vi.fn(() => roll) }
}

type Race = ReturnType<typeof createRace>
function advance(race: Race, ticks: number) {
  for (let i = 0; i < ticks; i++) race.step()
}

it('shares a reproducible course with broken centers, marked safe lanes and full-width streams', () => {
  const round = setup(8)
  const race = createRace(round)
  const course = race.course
  expect(round.random).toHaveBeenCalledTimes(1)
  for (const seat of race.seats) {
    const state = JSON.parse(JSON.stringify(race.frame(seat)))
    expect(state).not.toHaveProperty('seats')
    const copy = createCourse(state.seed)
    expect(copy.orbs).toEqual(course.orbs)
    expect(copy.anvils).toEqual(course.anvils)
    expect(copy.gaps).toEqual(course.gaps)
    expect(copy.volleys).toEqual(course.volleys)
  }
  expect(createCourse(10).orbs).not.toEqual(createCourse(42).orbs)
  for (let seed = 0; seed < 128; seed++) {
    const map = createCourse(seed)
    expect(map.gaps.filter(map.streamAt)).toHaveLength(7)
    expect(map.anvils).toHaveLength(5)
    let broken = 0
    for (const { z, lane } of map.orbs) {
      if (map.jumpAt(z)) {
        if ([-1, 0, 1].some((x) => map.floorAt(z, x))) throw Error('Partial jump row')
      } else {
        if (!map.floorAt(z, Math.round(lane))) throw Error('Trail leads off edge')
        if (!map.floorAt(z, 0)) broken++
      }
    }
    expect(broken).toBeGreaterThanOrEqual(45)
    for (const { z, lane } of map.anvils) {
      expect(map.floorAt(z, lane)).toBe(true)
      expect(map.orbs[z - 1].lane).not.toBe(lane)
    }
    for (const lane of [-1, 0, 1]) expect(map.floorAt(finish - 4, lane)).toBe(true)
    map.gaps.forEach((z, i) => {
      for (const lane of [-1, 0, 1]) {
        const landing = map.respawn(z, lane)
        if (landing.row !== z + 2) throw Error('Wrong bank')
        for (let n = 0; n <= 2; n++) {
          if (!map.floorAt(landing.row + n, landing.lane)) throw Error('Unsafe respawn')
        }
      }
      expect(z - map.volleys[i]).toBeGreaterThanOrEqual(i ? 9 : 8)
      if (i + 1 < map.volleys.length) expect(map.volleys[i + 1] - z).toBeGreaterThanOrEqual(9)
    })
  }
})

// Follow the guaranteed route using only legal swipes. Even at top speed there
// is enough space to finish each maneuver before the next one starts.
it.each(['minimum', 'default', 'maximum'])('can clear every obstacle at %s speed', (mode) => {
  for (let seed = 0; seed < 32; seed++) {
    const round = setup(seed % 2 ? 4 : 8, seed / 32)
    const settings = round.options.minigames.templeRun
    if (mode === 'minimum')
      Object.assign(settings, { blocksPerSecond: 5, speedPerLevel: 0, extraSpeedPerHuman: 0 })
    if (mode === 'maximum') Object.assign(settings, { blocksPerSecond: 8, extraSpeedPerHuman: 2 / 7 })
    const race = createRace(round)
    const seat = race.seats[seed % 2]
    const p = seat.runner
    let gap = 0,
      volley = 0
    advance(race, introTicks)
    for (let seq = 1; seq <= hz * 75 && !race.winner; seq++) {
      const lead = p.speed / actionRate(p.speed)
      if (race.course.gaps[gap] <= p.distance + lead * 0.24) {
        race.input(seat.id, { epoch: 0, seq, swipe: 'up' })
        gap++
      } else if (race.course.volleys[volley] <= p.distance + lead * 0.26) {
        race.input(seat.id, { epoch: 0, seq, swipe: 'down' })
        volley++
      } else {
        const next = race.course.orbs[Math.floor(p.distance + lead * 0.1)]
        const lane = Math.round(next?.lane ?? 0)
        if (lane !== p.lane) race.input(seat.id, { epoch: 0, seq, swipe: lane < p.lane ? 'left' : 'right' })
      }
      race.step()
      if (p.recovering) throw Error('Unexpected ' + p.hit + ' at ' + seed + '/' + p.distance)
    }
    expect(race.first).toBe(seat)
    expect(p.distance).toBe(finish)
    if (mode !== 'minimum') {
      expect(p.speed).toBeGreaterThan(10.5)
      expect(p.speed).toBeCloseTo(seat.base * 1.05 ** experience(p.xp).level)
    }
    if (mode === 'default') {
      // An error-free run beats the roughly 45-second demo pace.
      const seconds = (race.tick - introTicks) / hz
      expect(seconds).toBeGreaterThan(35)
      expect(seconds).toBeLessThan(39)
    }
  }
})

it.each([3, 4, 8])('sends the delayed Genie pose only to humans at %i seats', (count) => {
  const round = setup(count)
  round.genieId = String(count - 1)
  const race = createRace(round)
  const genie = race.seats[count - 1]
  const human = race.seats[0]
  advance(race, introTicks)
  race.input(genie.id, { epoch: 0, seq: 1, swipe: 'right' })
  race.input(genie.id, { epoch: 0, seq: 2, swipe: 'up' })
  advance(race, 3)
  const { lane, x, distance, speed, jump, roll } = genie.runner
  expect(race.frame(human).trail).toBeUndefined()
  advance(race, trailTicks)
  const expected = { lane, x, distance, speed, jump, roll }
  for (const seat of race.seats) {
    const f = race.frame(seat)
    expect(f.genie).toBe(seat === genie)
    expect(f.trail).toEqual(seat === genie ? undefined : expected)
    if (f.trail) f.trail.x = -1
  }
  race.reset(human)
  expect(race.frame(human).trail).toEqual(expected)
  for (let i = 0; i < hz && !genie.runner.recovering; i++) race.step()
  expect(genie.runner.hit).toBe('arrow')
  expect(race.frame(human).trail).toBeUndefined()
  advance(race, recoveryTicks + trailTicks)
  expect(race.frame(human).trail?.distance).toBeGreaterThan(distance)
  advance(race, hz * 180)
  expect(race.winner).toBeDefined()
  expect(race.frame(human).trail).toBeUndefined()
})

it('sends all current human positions only to the Genie and keeps input and scoring private', () => {
  const round = setup(8)
  round.genieId = '3'
  const race = createRace(round)
  const genie = race.seats[3]
  expect(race.frame(genie).humans).toBeUndefined()
  advance(race, introTicks)
  race.input('2', { epoch: 0, seq: 1, swipe: 'right' })
  race.input('7', { epoch: 0, seq: 1, swipe: 'up' })
  advance(race, 4)
  const frame = race.frame(genie)
  const humans = race.seats.filter((s) => !s.genie)
  expect(frame.humans).toEqual(
    humans.map(({ runner: { lane, x, distance, speed, jump, roll, recovering } }) => ({
      lane,
      x,
      distance,
      speed,
      jump,
      roll,
      recovering,
    })),
  )
  expect(frame.humans).toHaveLength(7)
  for (const human of humans) expect(race.frame(human).humans).toBeUndefined()
  frame.humans![2].x = -1
  race.reset(genie)
  expect(race.frame(genie).humans![2].x).toBeGreaterThan(0)
  advance(race, hz)
  expect(race.frame(genie).humans!.every((h) => h.recovering > 0)).toBe(true)
  advance(race, hz * 180)
  expect(race.frame(genie).humans).toBeUndefined()
})

it('applies the Genie speed bonus and Strength pickup range independently', () => {
  for (const count of [3, 4, 8]) {
    const round = setup(count)
    round.players[2].stats.strength += 3
    const race = createRace(round)
    const [genie, ordinary, strong] = race.seats
    const c = round.options.minigames.templeRun
    expect(genie.runner.speed).toBeCloseTo(c.blocksPerSecond + (count - 1) * c.extraSpeedPerHuman)
    expect(ordinary.runner.speed).toBe(strong.runner.speed)
    expect(genie.reach).toBe(ordinary.reach)
    expect(strong.reach - ordinary.reach).toBeCloseTo(3 * c.pickupRangePerStrength)
    // Six ticks into a nine-tick swipe, the cat is a third of a lane
    // from the second orb. Strength can still help a late lane change.
    advance(race, introTicks)
    for (const seat of [ordinary, strong]) race.input(seat.id, { seq: 1, epoch: 0, swipe: 'right' })
    advance(race, 14)
    for (const seat of [ordinary, strong]) race.input(seat.id, { seq: 2, epoch: 0, swipe: 'left' })
    advance(race, 6)
    expect(race.frame(strong).collected).toEqual([2])
    expect(race.frame(ordinary).collected).toEqual([])
    expect(strong.runner.xp).toBe(1)
    expect(ordinary.runner.xp).toBe(0)
  }
})

it('never collects from a neighboring lane, even at maximum pickup reach', () => {
  const round = setup()
  round.players[1].stats.strength += 100
  const race = createRace(round)
  const seat = race.seats[1]
  advance(race, introTicks)
  race.input(seat.id, { seq: 1, epoch: 0, swipe: 'right' })
  advance(race, 21)
  expect(race.frame(seat).reach).toBe(seat.reach)
  expect(seat.runner.x).toBeCloseTo(1)
  expect(seat.nextOrb).toBe(2)
  expect(seat.runner.xp).toBe(0)
})

it('fills the meter one orb at a time and changes speed only at a new level', () => {
  expect(experience(0)).toEqual({ level: 0, progress: 0 })
  expect(experience(6)).toEqual({ level: 0, progress: 6 / 7 })
  expect(experience(7)).toEqual({ level: 1, progress: 0 })
  expect(experience(15)).toEqual({ level: 1, progress: 8 / 9 })
  expect(experience(16)).toEqual({ level: 2, progress: 0 })
  expect(experience(27)).toEqual({ level: 3, progress: 0 })
  expect(experience(finish - 1)).toEqual({ level: 15, progress: 14 / 37 })
  const round = setup()
  const race = createRace(round)
  const { blocksPerSecond } = round.options.minigames.templeRun
  const p = race.seats[1].runner
  advance(race, introTicks)
  for (let i = 0; p.xp < 27 && i < hz * 40; i++) {
    race.step()
    const level = p.xp < 7 ? 0 : p.xp < 16 ? 1 : p.xp < 27 ? 2 : 3
    expect(p.speed).toBeCloseTo(blocksPerSecond * 1.05 ** level)
  }
  expect(p.xp).toBe(27)
})

it('compounds every level through level 15 for humans and the fastest Genie', () => {
  const race = createRace(setup(8))
  advance(race, introTicks)
  for (let level = 1; level <= 15; level++) {
    const runners = race.seats.slice(0, 2)
    for (const seat of runners) {
      Object.assign(seat.runner, {
        xp: level * (level + 6) - 1,
        distance: 0.99,
      })
      seat.nextOrb = 0
    }
    const before = runners.map((s) => s.runner.speed)
    race.step()
    runners.forEach(({ runner }, i) => {
      expect(experience(runner.xp).level).toBe(level)
      expect(runner.speed).toBeCloseTo(before[i] * 1.05, 10)
    })
  }
})

it('rejects forged results, duplicate swipes, stale connections and premature or overlapping input', () => {
  const race = createRace(setup())
  const seat = race.seats[1]
  const move = { epoch: 0, seq: 1, swipe: 'left' }
  race.input('1', move)
  expect(seat.runner.lane).toBe(0)
  advance(race, introTicks)
  for (const message of [
    null,
    {},
    { winner: 'humans', speed: Infinity },
    { ...move, seq: NaN },
    { ...move, swipe: 'skip' },
  ])
    race.input('1', message)
  race.input('missing', move)
  expect(seat.runner.lane).toBe(0)
  race.input('1', move)
  race.input('1', { ...move, swipe: 'right' })
  expect(seat.runner.lane).toBe(-1)
  race.reset(seat)
  race.input('1', { ...move, seq: 2, swipe: 'up' })
  expect(seat.runner.jump).toBe(0)
  race.input('1', { ...move, epoch: 1, swipe: 'up' })
  advance(race, 9)
  expect(seat.runner.x).toBe(-1)
  race.input('1', { epoch: 1, seq: 2, swipe: 'up' })
  expect(seat.runner.jump).toBe(jumpTicks - 9)
  race.input('1', { epoch: 1, seq: 3, swipe: 'down' })
  expect(seat.runner).toMatchObject({ jump: 0, roll: rollTicks })
})

it('blocks only the struck runner and resumes after either hazard without losing speed', () => {
  const race = createRace(setup())
  const [, { runner: p }, { runner: q }] = race.seats
  advance(race, introTicks + 32)
  race.input('2', { epoch: 0, seq: 1, swipe: 'down' })
  for (let i = 0; i < 30 && !p.recovering; i++) race.step()
  expect(p).toMatchObject({ recovering: recoveryTicks, hit: 'arrow' })
  const before = p.distance,
    speed = p.speed
  race.input('1', { epoch: 0, seq: 1, swipe: 'left' })
  advance(race, recoveryTicks)
  expect(p).toMatchObject({ recovering: 0, distance: before, speed, lane: 0 })
  expect(q.distance).toBeGreaterThan(p.distance)
  for (let i = 0; i < 60 && !q.recovering; i++) race.step()
  expect(q.hit).toBe('lava')
  advance(race, respawnTicks + 30)
  expect(q.recovering).toBe(0)
  expect(q.distance).toBeGreaterThan(14.5)
})

it.each([0.49, 0.51])('breaks exact ties between sides once with roll %f and freezes all runners', (roll) => {
  const round = setup(8, roll)
  round.options.minigames.templeRun.extraSpeedPerHuman = 0
  const race = createRace(round)
  advance(race, hz * 180)
  expect(race.winner).toBe(roll < 0.5 ? 'genie' : 'humans')
  expect(round.random).toHaveBeenCalledTimes(2)
  expect(race.ending).toBe(endTicks)
  const frozen = race.seats.map(race.frame)
  expect(frozen.filter((f) => f.won)).toHaveLength(roll < 0.5 ? 1 : 7)
  race.input('1', { swipe: 'right', seq: 1, epoch: 0 })
  race.step()
  expect(race.seats.map(race.frame)).toEqual(frozen)
})

it('compares precise arrival times inside a tick, even when the last seat wins', () => {
  const round = setup()
  const race = createRace(round)
  advance(race, introTicks)
  race.seats[0].runner.distance = finish - 0.09
  race.seats[3].runner.distance = finish - 0.03
  race.step()
  expect(race.first).toBe(race.seats[3])
  expect(round.random).toHaveBeenCalledTimes(1)
  expect(race.winner).toBe('humans')
  expect(race.ending).toBe(0)
  advance(race, endTicks - 1)
  expect(race.ending).toBe(endTicks - 1)
})

it('requires a roll at every volley, even while airborne', () => {
  const race = createRace(setup())
  advance(race, introTicks)
  const [, jump, roll, stumble] = race.seats
  for (const seat of [jump, roll, stumble]) seat.runner.distance = 4.95
  race.input(jump.id, { seq: 1, epoch: 0, swipe: 'up' })
  race.input(roll.id, { seq: 1, epoch: 0, swipe: 'down' })
  race.step()
  expect(jump.runner.hit).toBe('arrow')
  expect(roll.runner.hit).toBeNull()
  expect(stumble.runner.hit).toBe('arrow')
})

it('shatters each anvil for all runners but strikes only its lane, including rolls and jumps', () => {
  const race = createRace(setup())
  advance(race, introTicks)
  const { lane, z } = race.course.anvils[0]
  const [, jump, roll, evade] = race.seats
  for (const seat of [jump, roll, evade]) {
    seat.nextVolley = race.course.volleys.filter((v) => v < z).length
    seat.runner.distance = z - 0.04
    seat.runner.x = seat.runner.lane = seat === evade ? (lane === 0 ? 1 : 0) : lane
  }
  race.input(jump.id, { seq: 1, epoch: 0, swipe: 'up' })
  race.input(roll.id, { seq: 1, epoch: 0, swipe: 'down' })
  race.step()
  for (const seat of [jump, roll, evade]) expect(race.frame(seat).shatter).toBeGreaterThan(0)
  expect(evade.runner.hit).toBeNull()
  for (const seat of [jump, roll])
    expect(seat.runner).toMatchObject({ hit: 'anvil', recovering: recoveryTicks })
  advance(race, recoveryTicks + 1)
  expect(jump.runner).toMatchObject({ shatter: 0, recovering: 0 })
})

it('returns a fallen cat to the surviving bridge instead of running above missing blocks', () => {
  const race = createRace(setup())
  advance(race, introTicks)
  const seat = race.seats[1]
  const p = seat.runner
  const bridge = race.course.orbs.find(({ z }) => !race.course.jumpAt(z) && !race.course.floorAt(z, 0))!
  seat.nextVolley = race.course.volleys.filter((v) => v < bridge.z).length
  seat.nextOrb = bridge.z - 1
  p.distance = bridge.z - 0.55
  race.step()
  expect(p).toMatchObject({ recovering: respawnTicks, lane: bridge.lane, x: bridge.lane, hit: 'lava' })
  advance(race, respawnTicks + 10)
  expect(p.recovering).toBe(0)
  expect(race.course.floorAt(Math.round(p.distance), p.x)).toBe(true)
})

it.each([5, 6, 10.5, 10 * 1.05 ** 15])(
  'includes the crossing in the two-second respawn at %i blocks/s',
  (speed) => {
    for (const stream of [false, true]) {
      const race = createRace(setup())
      advance(race, introTicks)
      const seat = race.seats[1]
      const p = seat.runner
      p.speed = speed
      const z = race.course.gaps.find((row) => race.course.streamAt(row) === stream)!
      seat.nextVolley = race.course.volleys.filter((v) => v < z).length
      seat.nextOrb = z - 1
      p.distance = z - 0.55
      race.step()
      expect(p.hit).toBe(stream ? 'stream' : 'lava')
      expect(race.course.floorAt(Math.round(p.distance), p.x)).toBe(true)
      expect(seat.nextOrb).toBe(z + 1)
      expect(p.recovering).toBe(2 * hz)
      advance(race, 2 * hz - 1)
      race.input(seat.id, { epoch: p.epoch, seq: 1, swipe: 'up' })
      expect(p).toMatchObject({ jump: 0, recovering: 1 })
      race.step()
      expect(p).toMatchObject({ xp: 0, recovering: 0, distance: z + 1.75 })
      race.input(seat.id, { epoch: p.epoch, seq: 2, swipe: 'up' })
      expect(p.jump).toBe(jumpTicks)
    }
  },
)

it.each(['bridge', 'gap', 'stream'])(
  'animates a missed %s from its exact impact through a grounded landing',
  (kind) => {
    const race = createRace(setup())
    const seat = race.seats[1]
    const p = seat.runner
    const course = race.course
    const z =
      kind === 'bridge'
        ? course.orbs.find((o) => !course.jumpAt(o.z) && !course.floorAt(o.z, 0))!.z
        : course.gaps.find((row) => course.streamAt(row) === (kind === 'stream'))!
    advance(race, introTicks)
    p.x = p.lane = kind === 'bridge' ? -course.orbs[z - 1].lane : 0
    p.distance = z - 0.55
    const origin = { x: p.x, distance: p.distance + p.speed / hz }
    seat.nextVolley = course.volleys.filter((v) => v < z).length
    seat.nextOrb = z - 1
    race.step()
    const impact = race.frame(seat)
    expect(impact.recovering).toBe(2 * hz)
    expect(respawn(impact, false)).toMatchObject({ camera: origin, hurt: true, alpha: 1 })
    expect(respawn(impact, true)).toBeUndefined()
    const target = { x: p.x, distance: p.distance }
    let last = origin
    let height = Infinity
    let shadow = 0
    let airborne = false
    let landed = false
    for (let i = 0; i < impact.recovering; i++) {
      const frame = race.frame(seat)
      const pose = respawn(frame, false)!
      // A phone predicting between packets and one reconnecting mid-drop
      // must see the same pose as the host.
      if (i === 18) {
        race.reset(seat)
        expect(respawn(JSON.parse(JSON.stringify(race.frame(seat))), false)).toEqual(pose)
      }
      expect(Math.abs(pose.camera.x - last.x)).toBeLessThan(0.13)
      expect(pose.camera.distance - last.distance).toBeGreaterThanOrEqual(-1e-8)
      expect(pose.camera.distance - last.distance).toBeLessThanOrEqual(p.speed / hz + 1e-8)
      last = pose.camera
      if (!pose.hurt) {
        if (!airborne) expect(pose.height).toBeGreaterThan(7)
        airborne = true
        expect(pose.height).toBeLessThanOrEqual(height)
        expect(pose.height).toBeGreaterThanOrEqual(0)
        expect(pose.shadow).toBeGreaterThanOrEqual(shadow)
        expect(pose).toMatchObject(target)
        height = pose.height
        shadow = pose.shadow
        if (height === 0) {
          landed = true
          expect(pose.camera).toEqual(target)
          expect(pose.shadow).toBe(1)
        }
      }
      frame.tick++
      move(frame)
      race.step()
      expect(respawn(frame, false)).toEqual(respawn(race.frame(seat), false))
    }
    expect(landed).toBe(true)
    expect(p.fall).toBeUndefined()
    expect(p).toMatchObject({ ...target, recovering: 0 })
    race.input(seat.id, { epoch: p.epoch, seq: 1, swipe: 'up' })
    expect(p.jump).toBe(jumpTicks)
  },
)

it('keeps a small marker over the landing lane until the cat enters each screen', () => {
  const race = createRace(setup())
  const seat = race.seats[1]
  advance(race, introTicks)
  // The cat falls from the center into a gap and returns above the far bank.
  seat.nextVolley = 1
  seat.nextOrb = 12
  seat.runner.distance = 12.45
  race.step()
  const ground = { x: 240, y: 635, scale: 96 }
  let marked = 0
  let size = 0
  let hostOnly = false
  while (seat.runner.recovering) {
    const pose = respawn(race.frame(seat), false)!
    const phone = markerPose(pose, ground, 72, 0)
    const host = markerPose(pose, ground, 260, 0)
    if (phone) {
      expect(phone.x).toBe(ground.x)
      marked++
      expect(phone.radius).toBeGreaterThanOrEqual(size)
      expect(host!.radius).toBeLessThanOrEqual(phone.radius)
      expect(host!.y - host!.radius).toBeGreaterThan(260)
      size = phone.radius
      expect(size).toBeLessThanOrEqual(31)
      for (const x of [65, 415]) {
        const side = markerPose(pose, { ...ground, x }, 72, 100)!
        expect(side.x - side.radius).toBeGreaterThan(100)
        expect(side.x + side.radius).toBeLessThan(380)
        expect(Math.sign(side.x - 240)).toBe(Math.sign(x - 240))
      }
    } else if (host) hostOnly = true
    if (pose.shadow === 1) expect(host).toBeUndefined()
    race.step()
  }
  expect(marked).toBeGreaterThan(hz)
  expect(marked).toBeLessThan(respawnTicks - hz / 4)
  expect(size).toBeGreaterThan(28)
  expect(hostOnly).toBe(true)
})

it('requires a jump across a lava stream and charges only once for the crossing', () => {
  const race = createRace(setup())
  advance(race, introTicks)
  const z = race.course.gaps.find(race.course.streamAt)!
  const [, jump, roll] = race.seats
  for (const seat of [jump, roll]) {
    seat.nextVolley = race.course.volleys.filter((v) => v < z).length
    seat.runner.distance = z - 0.55
  }
  race.input(jump.id, { seq: 1, epoch: 0, swipe: 'up' })
  race.input(roll.id, { seq: 1, epoch: 0, swipe: 'down' })
  advance(race, 23)
  expect(jump.runner.hit).toBeNull()
  expect(roll.runner.hit).toBe('stream')
  advance(race, respawnTicks)
  expect(roll.runner.distance).toBeGreaterThan(z + 1.5)
  expect(roll.runner.recovering).toBe(0)
})
