import { it, expect, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createArena, massFor, flightSeconds } from '../src/showdown/arena'
import { createBoard, field, pockets } from '../src/showdown/board'
import { STEP, GOAL, launch, step } from '../src/showdown/pinball'
import { startShowdown, type Frame } from '../src/showdown'
import type { Showdown } from '../src/showdown/types'

it('bounces off a peg, breaks a dead-center bounce and settles', () => {
  const body = launch(0.5, 0.5, 0.5)
  let bounced = false,
    pocket
  for (let tick = 0; tick < 8 / STEP + 1 && pocket === undefined; tick++) {
    pocket = step(body, field)
    if (body.vy < 0) bounced = true
  }
  expect(bounced).toBe(true)
  expect(pocket).toBeGreaterThanOrEqual(0)
  expect(pocket).toBeLessThan(field.count)
})

const roster = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  name: 'Seat ' + i,
  stats: defaults.startingStats,
  hasOrangeHead: false,
}))
it.each([3, 4, 8])('shrinks to a winner with %i seats even with no input', (count) => {
  for (const players of [roster.slice(0, count), roster.slice(0, count).reverse()]) {
    const arena = createArena(players, '0', () => 0.35)
    expect(arena.view.players).toHaveLength(count - 1)
    expect(arena.view.players.some((p) => p.id === '0')).toBe(false)
    for (let i = 0; i < 43 / STEP && !arena.view.winner; i++) arena.step(STEP)
    expect(arena.view.winner).toBeTruthy()
    expect(arena.view.radius).toBeLessThan(1)
  }
})
it.each([0, 0.49, 0.5, 0.999])('only draws from simultaneous finalists at %s', (roll) => {
  const a = createArena(roster.slice(0, 4), '0', () => roll)
  const [out, b, c] = a.view.players
  out.x = 2
  a.step(STEP)
  expect(a.view.winner).toBeUndefined()
  b.x = -2
  c.x = 2
  a.step(STEP)
  expect(a.view.winner).toBe(roll < 0.5 ? b.id : c.id)
})
it('gives heavier balls more momentum with diminishing returns and clears steering on pause', () => {
  expect(massFor(20) - massFor(10)).toBeLessThan(massFor(10) - massFor(0))
  const a = createArena(roster.slice(0, 4), '0', () => 0)
  const [b, c] = a.view.players
  Object.assign(b, { x: -0.09, y: 0, mass: massFor(50), vx: 1 })
  Object.assign(c, { x: 0.09, y: 0, mass: massFor(0), vx: -1 })
  a.step(STEP)
  expect(c.vx).toBeGreaterThan(-b.vx)
  a.steer(b.id, { x: 1, y: 1 })
  expect(Math.hypot(b.steer.x, b.steer.y)).toBeCloseTo(1)
  a.clear()
  expect(b.steer).toEqual({ x: 0, y: 0 })
})
it('transfers momentum according to the lighter metal ball mass after landing', () => {
  const arena = createArena(roster.slice(0, 4), '0', () => 0)
  const rider = arena.view.players[0]
  Object.assign(rider, { x: 0.22, y: 0, mass: massFor(0) })
  arena.target({ x: 0, y: 0 })
  const ball = arena.view.metal[0]
  ball.age = flightSeconds
  const speed = ball.vx
  arena.step(STEP)
  expect(rider.vx).toBeGreaterThan(0)
  expect(rider.vx).toBeCloseTo(2.5 * (speed - ball.vx))
})
it('awards all 11 pockets, accepts only valid token spends, then throws, hits and rolls', () => {
  const a = createArena(roster.slice(0, 4), '0', () => 0)
  const b = createBoard(12, () => 0)
  expect(b.state.remaining).toBe(46)
  const hit = (i: number) => {
    b.drop(0.5)
    Object.assign(b.state.balls.at(-1)!, { x: (i + 0.5) * field.pitch, y: GOAL })
    b.advance()
  }
  pockets.forEach((_, i) => hit(i))
  expect(b.state.tokens).toBe(3)
  expect(b.prizes).toEqual(pockets.filter((p) => p !== 'token'))
  b.spend(() => a.target({ x: 1, y: 1 }))
  expect(b.state.tokens).toBe(3)
  const victim = a.view.players[0]
  b.spend(() => a.target({ x: victim.x - 0.34, y: victim.y }))
  expect(b.state.tokens).toBe(2)
  for (let i = 0; i < Math.floor(flightSeconds / STEP); i++) a.step(STEP)
  expect(victim.vx).toBe(0)
  const before = a.view.metal[0].x
  a.step(STEP)
  // Halfway through the shockwave radius, the rider takes half the peak impulse.
  expect(victim.vx).toBeCloseTo(0.6 / victim.mass, 6)
  expect(a.view.metal[0].x).toBeGreaterThan(before)
  for (let i = 0; i < 3 / STEP; i++) a.step(STEP)
  expect(a.view.metal).toHaveLength(0)
})
it('drains only launched balls and awards late stats exactly once', () => {
  const b = createBoard(0, () => 0)
  expect(b.state.remaining).toBe(10)
  expect(b.drop(NaN)).toBe(false)
  b.drop(0.1)
  b.drop(0.5)
  b.state.balls.forEach((ball, i) => Object.assign(ball, { x: field.pitch * (i ? 5.5 : 1.5), y: GOAL }))
  b.close()
  expect(b.drop(0.1)).toBe(false)
  b.advance()
  b.advance()
  expect(b.state).toMatchObject({ tokens: 0, remaining: 0, balls: [] })
  expect(b.prizes).toEqual([{ stat: 'strength', amount: 1 }])
})
it('protects the board from other seats, replays, stale controls and duplicate finishes', () => {
  let now = 0,
    frame = () => {}
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    frame = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  const pen = new Proxy(
    { canvas: { width: 1000, height: 1000 } },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  )
  const screen = {
    ownerDocument: { createElement: () => ({ getContext: () => pen, setAttribute() {}, remove() {} }) },
    append() {},
  }
  const frames = new Map<string, Frame>()
  const finish = vi.fn()
  const deps: Showdown = {
    screen: screen as unknown as HTMLElement,
    players: roster,
    genieId: '0',
    humanity: 0,
    now: () => now,
    random: () => 0.5,
    send: (id, f) => frames.set(id, f as Frame),
    finish,
  }
  try {
    const live = startShowdown(deps)
    const drop = { kind: 'drop', seq: 1, epoch: 0, x: 0.5 }
    live.input!('0', drop)
    live.input!('0', drop)
    live.input!('1', { ...drop, seq: 2 })
    now = 100
    frame()
    expect(frames.get('0')?.board?.remaining).toBe(9)
    expect(frames.get('1')?.genieSeat).toBe(1)
    expect(frames.get('1')).not.toHaveProperty('board')
    expect(frames.get('1')?.arena.players[0]).not.toHaveProperty('steer')
    live.paused!(true)
    live.reconnect!('0')
    expect(frames.get('0')?.epoch).toBe(1)
    live.paused!(false)
    live.input!('0', { ...drop, seq: 2 })
    now = 200
    frame()
    expect(frames.get('0')?.board?.remaining).toBe(9)
    now = 50000
    frame()
    expect(finish).toHaveBeenCalledOnce()
    live.stop!()
    frame()
    expect(finish).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
