import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createCourse, finish } from './course'
import {
  createRace,
  endTicks,
  experience,
  hz,
  introTicks,
  jumpTicks,
  maxSpeed,
  recoveryTicks,
  rollTicks,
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

it('shares a reproducible route and keeps all narrow sections passable down the middle', () => {
  const round = setup(8)
  const race = createRace(round)
  const course = race.course
  expect(round.random).toHaveBeenCalledTimes(1)
  for (const seat of race.seats) {
    const state = JSON.parse(JSON.stringify(race.frame(seat)))
    expect(state).not.toHaveProperty('seats')
    const copy = createCourse(state.seed)
    expect(copy.orbs).toEqual(course.orbs)
    expect(copy.gaps).toEqual(course.gaps)
    expect(copy.volleys).toEqual(course.volleys)
  }
  expect(createCourse(10).orbs).not.toEqual(createCourse(42).orbs)
  for (let seed = 0; seed < 128; seed++) {
    const map = createCourse(seed)
    for (let row = 0; row <= finish; row++) {
      const gap = map.gaps.some((g) => row === g || row === g + 1)
      if (map.floorAt(row, 0) === gap) throw Error('Center lane mismatch at ' + seed + '/' + row)
    }
    for (const lane of [-1, 0, 1]) expect(map.floorAt(finish - 4, lane)).toBe(true)
    map.gaps.forEach((z, i) => {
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
    if (mode === 'maximum') Object.assign(settings, { blocksPerSecond: 8, speedPerLevel: 1 })
    const race = createRace(round)
    const seat = race.seats[seed % 2]
    const p = seat.runner
    let gap = 0,
      volley = 0
    advance(race, introTicks)
    for (let seq = 1; seq <= hz * 75 && !race.winner; seq++) {
      if (race.course.gaps[gap] <= p.distance + p.speed * 0.24) {
        race.input(seat.id, { epoch: 0, seq, swipe: 'up' })
        gap++
      } else if (race.course.volleys[volley] <= p.distance + p.speed * 0.26) {
        race.input(seat.id, { epoch: 0, seq, swipe: 'down' })
        volley++
      }
      race.step()
      if (p.recovering) throw Error('Unexpected ' + p.hit + ' at ' + seed + '/' + p.distance)
    }
    expect(race.first).toBe(seat)
    expect(p.distance).toBe(finish)
    if (mode === 'maximum') expect(p.speed).toBe(maxSpeed)
    if (mode === 'default') expect((race.tick - introTicks) / hz).toBeCloseTo(45, -1)
  }
})

it('applies the Genie speed bonus and Strength pickup range independently', () => {
  for (const count of [4, 8]) {
    const round = setup(count)
    round.players[2].stats.strength += 7
    const race = createRace(round)
    const [genie, ordinary, strong] = race.seats
    const c = round.options.minigames.templeRun
    expect(genie.runner.speed).toBeCloseTo(c.blocksPerSecond + (count - 1) * c.extraSpeedPerHuman)
    expect(ordinary.runner.speed).toBe(strong.runner.speed)
    expect(genie.reach).toBe(ordinary.reach)
    expect(strong.reach - ordinary.reach).toBeCloseTo(7 * c.pickupRangePerStrength)
    advance(race, introTicks + 32)
    for (const seat of [ordinary, strong]) race.input(seat.id, { seq: 1, epoch: 0, swipe: 'down' })
    advance(race, 20)
    expect(strong.runner.xp).toBe(5)
    expect(ordinary.runner.xp).toBe(4)
    expect(strong.runner.speed).toBe(ordinary.runner.speed)
  }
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
  const { speedPerLevel, blocksPerSecond } = round.options.minigames.templeRun
  const p = race.seats[1].runner
  advance(race, introTicks)
  for (let i = 0; p.xp < 27 && i < hz * 20; i++) {
    race.step()
    const level = p.xp < 7 ? 0 : p.xp < 16 ? 1 : p.xp < 27 ? 2 : 3
    expect(p.speed).toBeCloseTo(blocksPerSecond + level * speedPerLevel)
  }
  expect(p.xp).toBe(27)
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
  advance(race, recoveryTicks + 30)
  expect(q.recovering).toBe(0)
  expect(q.distance).toBeGreaterThan(14.5)
})

it.each([0.49, 0.51])('breaks exact ties between sides once with roll %f and freezes all runners', (roll) => {
  const round = setup(8, roll)
  round.options.minigames.templeRun.extraSpeedPerHuman = 0
  const race = createRace(round)
  advance(race, hz * 90)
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
