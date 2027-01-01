import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { markerPose, respawn } from './respawn'
import { createRace, hz, introTicks, jumpTicks, respawnTicks, rollTicks } from './match'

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

it('targets one runner on a narrow bridge with a timed attack that can be dodged by rolling', () => {
  for (const rolling of [false, true]) {
    const race = createRace(setup())
    expect(race.seats.map((s) => s.id)).toEqual(['0', '1', '2', '3'])
    const [seat, other] = race.seats
    const target = (seq: number, epoch = 0) => race.input('4', { target: '0', seq, epoch })
    advance(race, 8 * hz - 1)
    target(1)
    expect(race.frame(seat).anvil).toBeUndefined()
    race.step()
    race.resetGenie()
    target(2)
    expect(race.frame(seat).anvil).toBeUndefined()
    const bridge = race.course.orbs.find(({ z }) => !race.course.jumpAt(z) && !race.course.floorAt(z, 0))!
    Object.assign(seat.runner, {
      speed: 0.01,
      distance: bridge.z,
      x: bridge.lane,
      lane: bridge.lane,
      recovering: 0,
      hit: null,
    })
    seat.nextVolley = race.course.volleys.length
    seat.nextOrb = race.course.orbs.length
    target(1, 1)
    expect(race.frame(seat).anvil).toEqual({ lane: bridge.lane, impact: race.tick + hz * 1.5 })
    expect(race.genieFrame().cooldown).toBe(8)
    race.input('4', { target: '1', seq: 2, epoch: 1 })
    expect(race.frame(other).anvil).toBeUndefined()
    advance(race, hz * 1.5 - 10)
    if (rolling) race.input('0', { swipe: 'down', seq: 1, epoch: 0 })
    advance(race, 10)
    expect(seat.runner.hit).toBe(rolling ? null : 'anvil')
    expect(seat.runner.shatter).toBeGreaterThan(0)
    expect(race.genieFrame().cooldown).toBe(6.5)
    advance(race, 6.5 * hz)
    expect(race.genieFrame().cooldown).toBe(0)
  }
})
