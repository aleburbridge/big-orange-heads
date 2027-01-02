import { expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { createMatch, endingTicks, hz, knockback } from './match'
import { onIce, pickups, halfWidth, halfDepth } from './ice'

function game(count = 4, roll = 0.5, genieId = '') {
  const players = Array.from({ length: count }, (_, i) => ({
    id: '' + i,
    name: 'Seat ' + i,
    iq: 100,
    wishIds: Array(i).fill('push'),
    hasOrangeHead: false,
  }))
  const random = vi.fn(() => roll)
  const match = createMatch({
    players,
    genieId,
    options: defaults,
    random,
  })
  const { seats } = match.state
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) match.step()
  }
  random.mockClear()
  return { ...match, seats, random, advance }
}
const shot = { seq: 1, epoch: 1, fire: true, strafe: 0, forward: 0, yaw: 0 }

it('shares one detached view while keeping pickups and input epochs private', () => {
  const { frame, snapshot, seats, input, reset } = game(8)
  const [shooter, player] = seats
  input(shooter.id, shot)
  player.weapon = 'burst'
  reset(player)
  const arena = snapshot()
  const a = frame(shooter, arena)
  const b = frame(player, arena)
  expect(a.players).toBe(b.players)
  expect(a.balls).toBe(b.balls)
  expect(a).toMatchObject({ self: 0, weapon: undefined, epoch: 1 })
  expect(b).toMatchObject({ self: 1, weapon: 'burst', epoch: 2 })
  expect(a.balls[0].tail).toBeUndefined()
  expect(frame().balls[0].tail).toBeDefined()
  const x = a.players[0].x
  shooter.x += 1
  expect(a.players[0].x).toBe(x)
  expect(frame(player).players[0].x).toBe(shooter.x)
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
  advance(72)
  expect(p.y).toBe(initialY)
  expect(p.shot).toBe(0)
  input(p.id, { ...shot, seq: 3, forward: 1 })
  reset(p)
  input(p.id, { ...shot, seq: 4, forward: 1 })
  advance(72)
  expect(p.y).toBe(initialY)
  expect(p.shot).toBe(72)
  input(p.id, { ...shot, epoch: 2 })
  expect(p.shot).toBe(144)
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
  expect(state.winner).toBe(g.id)
  expect(frame(c).winner).toEqual({ name: g.name, index: g.index })
  const frozen = state.tick
  advance(endingTicks + 1)
  expect(state.tick).toBe(frozen)
  expect(state.ending).toBe(endingTicks)
})

it('awards the sole survivor a win without a draw on the final tick', () => {
  const { state, seats, step, random } = game(3, 0.25, '1')
  state.tick = 90 * hz - 1
  seats[0].x = halfWidth + 1
  step()
  expect(state.winner).toBe(seats[1].id)
  expect(random).not.toHaveBeenCalled()
})

it('draws once among survivors or just the last penguins to fall together', () => {
  for (const roll of [0, 0.49, 0.5, 0.999]) {
    for (const timeout of [true, false]) {
      const { state, seats, advance, random } = game(8, roll, '3')
      for (const p of seats.slice(2)) p.y = halfDepth + 1
      advance(1)
      expect(state.winner).toBeUndefined()
      if (timeout) state.tick = 90 * hz - 1
      else for (const p of seats.slice(0, 2)) p.y = halfDepth + 1
      advance(240)
      expect(state.winner).toBe(seats[roll < 0.5 ? 0 : 1].id)
      expect(random).toHaveBeenCalledTimes(1)
    }
  }
})

it('starts everyone on distinct safe ice with equal throws and excludes the outgoing Genie', () => {
  for (let count = 3; count <= 8; count++) {
    for (const genie of ['', '1']) {
      const { seats, input, state, frame, snapshot } = game(count, 0.5, genie)
      expect(seats).toHaveLength(genie ? count - 1 : count)
      expect(new Set(seats.map((p) => p.x + '/' + p.y)).size).toBe(seats.length)
      input(genie, shot)
      expect(state.balls).toHaveLength(0)
      for (const p of seats) {
        expect(onIce(p.x, p.y)).toBe(true)
        expect(p.reload).toBe(1.2 * hz)
        input(p.id, shot)
      }
      expect(state.balls.map((b) => b.power)).toEqual(seats.map(() => 1))
      seats[0].weapon = 'bomb'
      expect(frame(undefined, snapshot())).toMatchObject({ self: undefined, weapon: undefined, epoch: 0 })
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
      seats: [shooter, direct, near, far],
    } = game()
    const spot = pickups.find((p) => p.weapon === weapon)!
    Object.assign(shooter, { x: spot.x, y: spot.y })
    input(shooter.id, { ...shot, yaw: Math.PI })
    input(shooter.id, { ...shot, seq: 2, fire: false })
    step()
    input(shooter.id, { ...shot, seq: 3 })
    input(shooter.id, { type: 'power', epoch: shooter.epoch, pickup: shooter.pickup })
    expect(frame(shooter).powerQueued).toBe(true)
    expect(frame(shooter).weapon).toBe(weapon)
    state.tick = 15 * hz - 2
    Object.assign(shooter, { x: 0, y: 1 })
    Object.assign(direct, { x: 0, y: 0 })
    Object.assign(near, { x: 2.5, y: 0 })
    Object.assign(far, { x: 5, y: 0 })
    step()
    expect(frame(shooter).weapon).toBeUndefined()
    const power = 18 * (weapon === 'bomb' ? 3 : 2) * knockback(state.tick / hz) * 0.92
    expect(direct.vy).toBeCloseTo(-power)
    expect(near.vx).toBeCloseTo(weapon === 'bomb' ? 0 : power / 2)
    expect(far.hit).toBeLessThan(0)
    expect(shooter.hit).toBeLessThan(0)
    expect(frame().blasts.length).toBe(weapon === 'bomb' ? 0 : 1)
    for (let i = 0; i < shooter.reload; i++) step()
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
    expect(b.power).toBeCloseTo(1 / 4)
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
