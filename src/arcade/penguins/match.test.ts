import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createMatch, endingTicks, hz, knockback, radius } from './match'

function game(count = 4, roll = 0.5) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: '' + i,
    name: 'Seat ' + i,
    stats: { ...defaults.startingStats, strength: i * 10 },
    hasOrangeHead: false,
  }))
  const random = vi.fn(() => roll)
  const match = createMatch({ players, genieId: '0', options: defaults, random })
  const { seats } = match.state
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) match.step()
  }
  return { ...match, seats, random, advance }
}
const shot = { seq: 1, epoch: 1, fire: true, strafe: 0, forward: 0, yaw: 0 }
it.each([4, 8])('spawns %i distinct penguins, with a private reload clock per player', (count) => {
  const { seats, input, frame, advance } = game(count)
  expect(new Set(seats.map((p) => p.x + ',' + p.y)).size).toBe(count)
  for (const p of seats) {
    expect(Math.hypot(p.x, p.y)).toBeLessThan(radius)
    expect(frame(p).self).toBe(p.index)
    expect(frame(p).players[0]).not.toHaveProperty('control')
    input(p.id, { ...shot, yaw: Math.atan2(p.x, -p.y) })
  }
  advance(35)
  expect(seats.every((p) => p.shot === 0)).toBe(true)
  advance(1)
  expect(seats[0].shot).toBe(36)
  expect(seats[1].shot).toBe(0)
  advance(36)
  expect(seats.every((p) => p.shot === 72)).toBe(true)
  expect(seats.every((p) => p.hit < 0)).toBe(true)
})
it('scales each impact by starting Strength and time of impact, including the 11× cap', () => {
  expect([0, 7.5, 15, 30, 45, 60, 90].map(knockback)).toEqual([1, 1.5, 2, 3, 7, 11, 11])
  for (const second of [15, 30, 60, 75]) {
    const {
      state,
      seats: [target, ally, shooter],
      input,
      advance,
    } = game()
    Object.assign(target, { x: 0, y: -1 })
    Object.assign(ally, { x: 0, y: 0 })
    Object.assign(shooter, { x: 0, y: 1 })
    state.tick = second * hz - 4
    input(shooter.id, shot)
    input(shooter.id, { ...shot, fire: false, seq: 2 })
    advance(4)
    expect(ally.hit).toBeLessThan(0)
    expect(target.hit).toBe(second * hz)
    expect(target.vy).toBeCloseTo(-9 * 1.2 * knockback(second) * 0.92)
    expect(state.balls).toHaveLength(0)
  }
})
it('rejects invalid samples, releases held input and invalidates stale reconnect packets', () => {
  const {
    input,
    reset,
    seats: [p],
    advance,
    state,
  } = game()
  for (const patch of [
    { yaw: NaN },
    { yaw: 4 },
    { fire: 1 },
    { strafe: 2 },
    { forward: Infinity },
    { seq: 0 },
    { seq: 1.1 },
    { epoch: 2 },
  ])
    input(p.id, { ...shot, ...patch })
  input('unknown', shot)
  expect(state.balls).toHaveLength(0)
  input(p.id, { ...shot, forward: 1 })
  input(p.id, { ...shot, seq: 2, fire: false })
  input(p.id, { ...shot, forward: 1 })
  advance(50)
  expect(p.y).toBe(-6)
  expect(p.shot).toBe(0)
  input(p.id, { ...shot, seq: 3, forward: 1 })
  reset(p)
  input(p.id, { ...shot, seq: 4, forward: 1 })
  advance(50)
  expect(p.y).toBe(-6)
  expect(p.shot).toBe(50)
  input(p.id, { ...shot, epoch: 2 })
  expect(p.shot).toBe(100)
})
it('eliminates humans permanently, only settling after the last fall', () => {
  const {
    seats: [g, a, b, c],
    input,
    step,
    state,
    frame,
    advance,
  } = game()
  a.x = b.x = 11
  step()
  expect(state.winner).toBeUndefined()
  input(a.id, { ...shot, epoch: a.epoch })
  expect(state.balls).toHaveLength(0)
  expect(frame(a).players[a.index].out).toBe(1)
  Object.assign(c, { x: 0, y: 9.98 })
  input(g.id, { ...shot, yaw: Math.PI })
  advance(hz)
  expect(c.out).toBeGreaterThan(1)
  expect(state.winner).toBe('genie')
  const frozen = state.tick
  advance(endingTicks + 1)
  expect(state.tick).toBe(frozen)
  expect(state.ending).toBe(endingTicks)
})
it('resolves a fall before the deadline and ignores later input', () => {
  const {
    state,
    seats: [g],
    step,
    random,
    input,
  } = game()
  state.tick = 90 * hz - 1
  g.y = -9.99
  input(g.id, { ...shot, forward: 1, fire: false })
  step()
  expect(state.winner).toBe('humans')
  expect(random).not.toHaveBeenCalled()
  input('1', shot)
  expect(state.balls).toHaveLength(0)
})
it.each([0.49, 0.5])('draws once between sides at timeout or mutual elimination with roll %f', (roll) => {
  for (const timeout of [true, false]) {
    const { state, seats, advance, random } = game(8, roll)
    if (timeout) state.tick = 90 * hz - 1
    else for (const p of seats) p.y = 11
    advance(240)
    expect(state.winner).toBe(roll < 0.5 ? 'humans' : 'genie')
    expect(random).toHaveBeenCalledTimes(1)
  }
})
