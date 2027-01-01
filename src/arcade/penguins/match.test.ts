import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createMatch, endingTicks, hz, knockback } from './match'
import { pickups, fromMission, halfWidth, halfDepth, moveOnIce, onIce } from './ice'

function game(count = 4, roll = 0.5) {
  const players = Array.from({ length: count }, (_, i) => ({
    id: '' + i,
    name: 'Seat ' + i,
    iq: 100,
    wishIds: Array(i).fill('push'),
    hasOrangeHead: false,
  }))
  const random = vi.fn(() => roll)
  const adjustIq = vi.fn()
  const match = createMatch({
    players,
    genieId: '0',
    twist: 'classic',
    adjustIq,
    options: defaults,
    random,
  })
  const { seats } = match.state
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) match.step()
  }
  return { ...match, seats, random, advance, adjustIq }
}
const shot = { seq: 1, epoch: 1, fire: true, strafe: 0, forward: 0, yaw: 0 }
it.each([3, 4, 5, 6, 7, 8])('spawns %i distinct penguins with separate reload clocks', (count) => {
  const { seats, input, frame, advance } = game(count)
  expect(new Set(seats.map((p) => p.x + ',' + p.y)).size).toBe(count)
  for (const p of seats) {
    expect(onIce(p.x, p.y)).toBe(true)
    for (let i = 0; i < 16; i++) {
      const t = (i * Math.PI) / 8
      expect(onIce(p.x + 3 * Math.cos(t), p.y + 3 * Math.sin(t))).toBe(true)
    }
    for (const other of seats)
      if (other !== p) expect(Math.hypot(p.x - other.x, p.y - other.y)).toBeGreaterThan(3)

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
it.each([
  [2, 0.7],
  [3, 0.6],
  [4, 0.5],
  [5, 0.4],
  [6, 0.3],
  [7, 0.2],
])('scales human throws against full Genie power with %i humans', (humans, ratio) => {
  const { input, state, seats } = game(humans + 1)
  input(seats[0].id, shot)
  input(seats[1].id, shot)
  const [genie, human] = state.balls
  expect(genie.power).toBe(1)
  // Seat 1 starts with one Packed Snow wish.
  expect(human.power).toBeCloseTo(ratio * 1.2)
})
it('charges each human fall once and exempts the falling Genie', () => {
  const { seats, step, advance, adjustIq } = game()
  seats[1].x = halfWidth + 1
  step()
  seats[0].x = seats[2].x = halfWidth + 1
  advance(30)
  expect(adjustIq.mock.calls).toEqual([
    ['1', -5, 'Fell off the ice'],
    ['2', -5, 'Fell off the ice'],
  ])
})
it('keeps starting team power after a fall and reconnect', () => {
  const { seats, step, input, reset, state } = game()
  seats[3].x = halfWidth + 1
  step()
  expect(seats[3].out).toBe(1)
  const shooter = seats[1]
  reset(shooter)
  input(shooter.id, { ...shot, epoch: shooter.epoch })
  expect(state.balls[0].power).toBeCloseTo(0.6 * 1.2)
})
it('scales each impact by Packed Snow stacks and time of impact, including the 11× cap', () => {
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
    Object.assign(shooter, { x: 0, y: 2.8 })
    state.tick = second * hz - 4
    input(shooter.id, shot)
    input(shooter.id, { ...shot, fire: false, seq: 2 })
    advance(4)
    expect(ally.hit).toBeLessThan(0)
    expect(target.hit).toBe(second * hz)
    expect(target.vy).toBeCloseTo(-10.8 * 1.4 * knockback(second) * 0.92)
    expect(state.balls).toHaveLength(0)
  }
})
it('keeps full Genie power and accounts for body and snowball radii separately', () => {
  for (const genieShooting of [false, true]) {
    // The ball grazes the target on the inside pass and misses by 0.01 on the other.
    const reach = genieShooting ? 1.36 : 2.59
    for (const offset of [-0.01, 0.01]) {
      const { seats, input, advance } = game()
      const [shooter, target] = genieShooting ? seats : [seats[1], seats[0]]
      Object.assign(shooter, { x: 0, y: 2 })
      Object.assign(target, { x: reach + offset, y: 0 })
      input(shooter.id, shot)
      advance(7)
      expect(target.hit > 0).toBe(offset < 0)
      if (offset < 0) {
        const power = genieShooting ? 18 : 10.8 * 1.2
        expect(target.vy).toBeCloseTo(-power * knockback(target.hit / hz) * 0.92 ** (8 - target.hit))
      }
    }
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
  const initialY = p.y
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
  expect(p.y).toBe(initialY)
  expect(p.shot).toBe(0)
  input(p.id, { ...shot, seq: 3, forward: 1 })
  reset(p)
  input(p.id, { ...shot, seq: 4, forward: 1 })
  advance(50)
  expect(p.y).toBe(initialY)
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
  a.x = b.x = halfWidth + 1
  step()
  expect(state.winner).toBeUndefined()
  input(a.id, { ...shot, epoch: a.epoch })
  expect(state.balls).toHaveLength(0)
  expect(frame(a).players[a.index].out).toBe(1)
  Object.assign(g, { x: 0, y: 18 })
  Object.assign(c, { x: 0, y: halfDepth - 0.5 })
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
  g.y = -halfDepth + 0.07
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
    else for (const p of seats) p.y = halfDepth + 1
    advance(240)
    expect(state.winner).toBe(roll < 0.5 ? 'humans' : 'genie')
    expect(random).toHaveBeenCalledTimes(1)
  }
})

it('keeps the southern glacier and cuts the eastern inlet out of the playable shoreline', () => {
  const dry = (east: number, north: number) => {
    const point = fromMission(east, north)
    return onIce(point.x, point.y)
  }
  expect(dry(274, 45)).toBe(true)
  expect(dry(317, 85)).toBe(true)
  expect(dry(317, 73)).toBe(false)
  expect(dry(317, 53)).toBe(true)
  expect(dry(246, 123)).toBe(false)
  expect(halfWidth * 2).toBeCloseTo(48.1, 1)
  expect(halfDepth * 2).toBeCloseTo(55.9, 1)
})

it('stops a fast hit on the first edge of the inlet, even with ice at both endpoints', () => {
  const start = fromMission(314, 74)
  const end = fromMission(314, 71.5)
  expect(onIce(start.x, start.y)).toBe(true)
  expect(onIce(end.x, end.y)).toBe(true)
  expect(moveOnIce(start, 0, end.y - start.y)).toBe(false)
  expect(start.y).toBeCloseTo(fromMission(314, 73.275).y, 2)
})

it.each([3, 8])('places only the three Flow of Ice weapons on playable ice with %i seats', (count) => {
  const { seats, frame, step } = game(count)
  expect(frame().pickups).toEqual(['bomb', 'burst', 'dynamite'])
  for (const { x, y } of pickups) expect(onIce(x, y)).toBe(true)
  step()
  expect(seats.every((p) => !p.weapon)).toBe(true)
})

it('awards one weapon to the closest player, keeps it through reconnect and respawns after 600 ticks', () => {
  const {
    frame,
    step,
    advance,
    seats: [genie, human],
    input,
    reset,
    state,
  } = game()
  const [bomb, burst] = pickups
  Object.assign(genie, { x: bomb.x + 1, y: bomb.y })
  Object.assign(human, { x: bomb.x, y: bomb.y })
  step()
  expect(state.cues.has('bonus')).toBe(true)
  expect(frame(human).weapon).toBe('bomb')
  expect(frame(genie).weapon).toBeUndefined()
  expect(frame().players[1]).not.toHaveProperty('weapon')
  reset(human)
  Object.assign(human, { x: burst.x, y: burst.y })
  step()
  expect(frame(human).weapon).toBe('bomb')
  expect(frame().pickups).toEqual(['burst', 'dynamite'])
  input(human.id, { type: 'power', epoch: human.epoch, pickup: human.pickup })
  input(human.id, { ...shot, epoch: human.epoch, seq: 2, fire: false })
  expect(state.balls[0].power).toBeCloseTo(3 * 0.6 * 1.2)
  expect(frame(human).weapon).toBeUndefined()
  advance(598)
  expect(frame().pickups).not.toContain('bomb')
  expect(frame(genie).weapon).toBeUndefined()
  step()
  expect(frame(genie).weapon).toBe('bomb')
})

it.each(['bomb', 'dynamite'] as const)(
  'uses %s on just the next legal shot and respects the impact clock',
  (weapon) => {
    const {
      state,
      frame,
      step,
      input,
      seats: [genie, direct, near, far],
    } = game()
    const spot = pickups.find((p) => p.weapon === weapon)!
    Object.assign(genie, { x: spot.x, y: spot.y })
    input(genie.id, { ...shot, yaw: Math.PI })
    input(genie.id, { ...shot, seq: 2, fire: false })
    step()
    input(genie.id, { ...shot, seq: 3 })
    input(genie.id, { type: 'power', epoch: genie.epoch, pickup: genie.pickup })
    expect(frame(genie).powerQueued).toBe(true)
    expect(frame(genie).weapon).toBe(weapon)
    state.tick = 15 * hz - 2
    Object.assign(genie, { x: 0, y: 1 })
    Object.assign(direct, { x: 0, y: 0 })
    Object.assign(near, { x: 2.5, y: 0 })
    Object.assign(far, { x: 5, y: 0 })
    step()
    expect(frame(genie).weapon).toBeUndefined()
    const power = 18 * (weapon === 'bomb' ? 3 : 2) * knockback(state.tick / hz) * 0.92
    expect(direct.vy).toBeCloseTo(-power)
    expect(near.vx).toBeCloseTo(weapon === 'bomb' ? 0 : power / 2)
    expect(far.hit).toBeLessThan(0)
    expect(genie.hit).toBeLessThan(0)
    expect(frame().blasts.length).toBe(weapon === 'bomb' ? 0 : 1)
    for (let i = 0; i < genie.reload; i++) step()
    expect(state.balls.some((b) => b.weapon)).toBe(false)
    expect(frame().blasts).toEqual([])
  },
)

it('auto-fires ten quarter-strength fish, tracks steering and resumes normal reload from the last fish', () => {
  const {
    state,
    step,
    seats: [, human],
    input,
    advance,
    reset,
  } = game()
  const [, spot] = pickups
  Object.assign(human, { x: spot.x, y: spot.y })
  step()
  input(human.id, { ...shot, fire: false })
  input(human.id, { type: 'power', epoch: human.epoch, pickup: human.pickup })
  input(human.id, { ...shot, seq: 2, yaw: 0.4, fire: false })
  advance(5)
  expect(state.balls).toHaveLength(1)
  reset(human)
  advance(49)
  expect(state.balls).toHaveLength(10)
  expect(state.balls[0].dx).toBe(0)
  for (const b of state.balls) {
    expect(b.weapon).toBe('burst')
    expect(b.power).toBeCloseTo((0.6 * 1.2) / 4)
  }
  expect(state.balls[9].dx).toBeCloseTo(Math.sin(0.4))
  const last = human.shot
  input(human.id, { ...shot, epoch: human.epoch })
  advance(human.reload - 1)
  expect(human.shot).toBe(last)
  step()
  expect(human.shot).toBe(last + human.reload)
  expect(state.balls.at(-1)?.weapon).toBeUndefined()
})

it('cancels the rest of a burst on a fall', () => {
  const {
    seats: [, human],
    step,
    input,
    advance,
  } = game()
  const [, spot] = pickups
  Object.assign(human, { x: spot.x, y: spot.y })
  step()
  input(human.id, { ...shot, fire: false })
  input(human.id, { type: 'power', epoch: human.epoch, pickup: human.pickup })
  human.x = halfWidth + 1
  advance(hz)
  expect(human.out).toBe(2)
  expect(human.shot).toBe(1)
})

it('keeps Dynamite Fish splash off nearby teammates and the shooter', () => {
  const {
    seats: [genie, human, ally],
    step,
    input,
    frame,
  } = game(3)
  const spot = pickups.find((p) => p.weapon === 'dynamite')!
  Object.assign(human, { x: spot.x, y: spot.y })
  step()
  Object.assign(genie, { x: 0, y: 0 })
  Object.assign(human, { x: 0, y: 2.8 })
  Object.assign(ally, { x: 0, y: 1 })
  input(human.id, { ...shot, fire: false })
  input(human.id, { type: 'power', epoch: human.epoch, pickup: human.pickup })
  step()
  expect(frame().blasts).toHaveLength(1)
  expect(genie.vy).toBeCloseTo(-2 * 18 * 0.7 * 1.2 * knockback(2 / hz) * 0.92)
  expect(ally.hit).toBeLessThan(0)
  expect(human.hit).toBeLessThan(0)
})

it('holds a pickup through regular fire and ignores stale power presses', () => {
  const {
    input,
    step,
    seats: [genie],
    state,
    advance,
  } = game()
  const spot = pickups[0]
  Object.assign(genie, { x: spot.x, y: spot.y })
  input(genie.id, shot)
  step()
  input(genie.id, { type: 'power', epoch: genie.epoch, pickup: genie.pickup - 1 })
  advance(genie.reload)
  expect(genie.weapon).toBe(spot.weapon)
  expect(state.balls.at(-1)?.weapon).toBeUndefined()
  input(genie.id, { type: 'power', epoch: genie.epoch, pickup: genie.pickup })
  advance(genie.reload)
  expect(genie.weapon).toBeUndefined()
  expect(state.balls.at(-1)?.weapon).toBe(spot.weapon)
})

it('combines Blizzard with the owner’s shorter reload and rewards a pickup once', () => {
  const adjustIq = vi.fn()
  const players = ['0', '1', '2'].map((id) => ({
    id,
    name: id,
    iq: 100,
    hasOrangeHead: false,
    wishIds: id === '1' ? ['loot', 'loot', 'reload'] : [],
  }))
  const match = createMatch({
    players,
    genieId: '0',
    twist: 'blizzard',
    options: defaults,
    random: () => 0.5,
    adjustIq,
  })
  const [genie, human, other] = match.state.seats
  expect(other.reload).toBe(Math.round((defaults.minigames.penguins.reloadSeconds * hz) / 2))
  expect(genie.reload).toBe(other.reload / 2)
  expect(human.reload).toBe(Math.round(other.reload * 0.85))
  Object.assign(human, { x: pickups[0].x, y: pickups[0].y })
  match.step()
  match.step()
  expect(adjustIq).toHaveBeenCalledExactlyOnceWith('1', 10)
})
