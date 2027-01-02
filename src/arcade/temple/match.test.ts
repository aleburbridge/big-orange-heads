import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { markerPose, respawn } from './respawn'
import {
  createRace,
  hz,
  introTicks,
  jumpTicks,
  move,
  respawnTicks,
  rollTicks,
  shatterTicks,
  warningTicks,
} from './match'

function setup(count = 4, roll = 0.13) {
  const players = Array.from({ length: count + 1 }, (_, i) => ({
    id: String(i),
    name: 'Runner ' + i,
    hasOrangeHead: false,
    iq: 100,
    wishIds: [],
  }))
  const options = structuredClone(defaults)
  return { players, options, genieId: String(count), random: vi.fn(() => roll) }
}

type Race = ReturnType<typeof createRace>
function advance(race: Race, ticks: number) {
  for (let i = 0; i < ticks; i++) race.step()
}

it('shares only rival motion and lets a phone advance ghosts without moving any live runner', () => {
  const race = createRace(setup(7))
  expect(race.frame(race.seats[0]).ghosts).toEqual([])
  advance(race, introTicks)
  race.seats.forEach(({ runner }, i) => {
    runner.distance = i / 10
    runner.xp = i + 12
  })
  race.input('2', { epoch: 0, seq: 1, swipe: 'right' })
  race.input('3', { epoch: 0, seq: 1, swipe: 'up' })
  const frame = race.frame(race.seats[1])
  expect(frame.ghosts.map((g) => g.distance)).toEqual([0, 0.2, 0.3, 0.4, 0.5, 0.6])
  for (const g of frame.ghosts) {
    expect(g).not.toHaveProperty('epoch')
    expect(g).not.toHaveProperty('xp')
    expect(g).not.toHaveProperty('collected')
    move(g)
  }
  expect(frame.ghosts[1].x).toBeGreaterThan(0)
  expect(frame.ghosts[2].jump).toBe(jumpTicks - 1)
  expect(race.seats[2].runner.x).toBe(0)
  expect(race.seats[3].runner.jump).toBe(jumpTicks)
  race.step()
  expect(race.frame(race.seats[1]).ghosts).toEqual(frame.ghosts)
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

it('accepts only a fresh Genie lane selection and keeps the active drop through reconnects', () => {
  const race = createRace(setup())
  const [seat] = race.seats
  const drop = { lane: 0, epoch: 0, seq: 1 }
  const warning = () => race.frame(seat).anvil
  advance(race, 8 * hz - 1)
  race.input('4', drop)
  race.step()
  race.input('4', drop)
  race.input('0', { ...drop, seq: 2 })
  race.input('4', { target: '0', epoch: 0, seq: 2 })
  for (const lane of [null, undefined, NaN, Infinity, '0', true, -2, 0.5, 2])
    race.input('4', { ...drop, lane, seq: 2 })
  expect(warning()).toBeUndefined()
  race.resetGenie()
  race.input('4', { ...drop, seq: 3 })
  expect(warning()).toBeUndefined()
  race.input('4', { ...drop, epoch: 1 })
  const attack = { lane: 0, impact: race.tick + 90 }
  expect(warning()).toEqual(attack)
  expect(race.genieFrame()).toMatchObject({ cooldown: 8, dropping: 0 })
  race.reset(seat)
  race.resetGenie()
  race.input('4', { lane: -1, epoch: 2, seq: 1 })
  expect(warning()).toEqual(attack)
  advance(race, warningTicks)
  expect(race.genieFrame().dropping).toBeUndefined()
  expect(race.genieFrame().cooldown).toBe(6.5)
  advance(race, shatterTicks + 1)
  expect(warning()).toBeUndefined()
  advance(race, 8 * hz - warningTicks - shatterTicks - 1)
  expect(race.genieFrame().cooldown).toBe(0)
  race.input('4', { lane: -1, epoch: 2, seq: 1 })
  expect(warning()).toBeUndefined()
  race.input('4', { lane: -1, epoch: 2, seq: 2 })
  expect(warning()?.lane).toBe(-1)
})

it('strikes the chosen lane on every track at once and resolves each dodge independently', () => {
  const race = createRace(setup(6))
  advance(race, 8 * hz)
  const bridge = race.course.orbs.find(({ z }) => !race.course.jumpAt(z) && !race.course.floorAt(z, 0))!
  const lane = bridge.lane
  expect(Math.abs(lane)).toBe(1)
  race.input('6', { lane, seq: 1, epoch: 0 })
  const impact = race.tick + warningTicks
  advance(race, warningTicks - 10)
  // Two runners on the narrow bridge, four on open road in different states.
  for (const [i, seat] of race.seats.entries()) {
    const x = i === 3 ? 0 : lane
    Object.assign(seat.runner, {
      distance: i < 2 ? bridge.z : 2 * i,
      speed: i < 2 ? 1 : i + 3,
      lane: x,
      x,
      jump: 0,
      roll: 0,
      fall: undefined,
      recovering: i === 5 ? 15 : 0,
      hit: null,
    })
    seat.nextVolley = race.course.volleys.length
    seat.nextOrb = race.course.orbs.length
    expect(race.frame(seat).anvil).toEqual({ lane, impact })
  }
  race.input('1', { swipe: 'down', seq: 1, epoch: 0 })
  race.input('4', { swipe: lane === 1 ? 'left' : 'right', seq: 1, epoch: 0 })
  advance(race, 9)
  expect(race.seats.every((s) => s.runner.hit === null)).toBe(true)
  race.step()
  expect(race.seats.map((s) => s.runner.hit)).toEqual(['anvil', null, 'anvil', null, null, null])
  expect(race.seats.every((s) => s.runner.shatter === shatterTicks)).toBe(true)
  const impacts = race.seats.map((s) => s.runner.distance)
  expect(race.seats[5].runner.recovering).toBe(5)
  race.step()
  expect(race.seats.every((s) => s.runner.shatter === shatterTicks - 1)).toBe(true)
  expect(race.seats.map((s) => race.frame(s).shatterAt)).toEqual(impacts)
  advance(race, shatterTicks - 1)
  expect(race.seats.every((s) => s.runner.shatterAt === undefined)).toBe(true)
})
