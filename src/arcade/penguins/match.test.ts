import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createMatch, endingTicks, hz, knockback } from './match'
import { pickups, halfWidth, halfDepth } from './ice'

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

it('shares one detached view while keeping pickups, masks and input epochs private', () => {
  const { frame, snapshot, seats, input, reset } = game(8)
  const [genie, player] = seats
  genie.mask = 'oni'
  input(genie.id, shot)
  player.weapon = 'burst'
  reset(player)
  const arena = snapshot()
  const a = frame(genie, arena)
  const b = frame(player, arena)
  expect(a.players).toBe(b.players)
  expect(a.balls).toBe(b.balls)
  expect(a).toMatchObject({ mask: 'oni', self: 0, weapon: undefined, epoch: 1 })
  expect(b).toMatchObject({ mask: undefined, self: 1, weapon: 'burst', epoch: 2 })
  expect(a.balls[0].tail).toBeUndefined()
  expect(frame().balls[0].tail).toBeDefined()
  const x = a.players[0].x
  genie.x += 1
  expect(a.players[0].x).toBe(x)
  expect(frame(player).players[0].x).toBe(genie.x)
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

it('draws once between sides at timeout or mutual elimination', () => {
  for (const roll of [0.49, 0.5]) {
    for (const timeout of [true, false]) {
      const { state, seats, advance, random, adjustIq } = game(8, roll)
      if (timeout) state.tick = 90 * hz - 1
      else for (const p of seats) p.y = halfDepth + 1
      advance(240)
      expect(adjustIq.mock.calls).toEqual(
        timeout ? [] : seats.slice(1).map((p) => [p.id, -5, 'Fell off the ice']),
      )
      expect(state.winner).toBe(roll < 0.5 ? 'humans' : 'genie')
      expect(random).toHaveBeenCalledTimes(1)
    }
  }
})

it('uses an explosive pickup on just the next legal shot and respects the impact clock', () => {
  for (const weapon of ['bomb', 'dynamite'] as const) {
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
  }
})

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
