import { expect, it, vi } from 'vitest'
import options from '../../../spec/big-orange-heads-options.json'
import { createMatch, hz } from './simulation'
import { berryRadius, bombRadius, clear, clearBall, moveBall, halfHeight, halfWidth, move } from './physics'
import type { Character, Control } from './types'
import { respawnTicks } from './wishes'

function match(count = 3, queen: string[] = [], worker: string[] = [], twist = 'classic') {
  const adjustIq = vi.fn()
  const players = Array.from({ length: count }, (_, index) => ({
    id: String(index),
    name: 'Seat ' + index,
    iq: 100,
    hasOrangeHead: false,
    wishIds: index === 0 ? queen : index === 1 ? worker : [],
  }))
  const game = createMatch({ players, genieId: '0', random: () => 0.5, options, adjustIq, twist })
  const { state } = game
  const advance = (ticks: number) => {
    for (let tick = 0; tick < ticks; tick++) game.step()
  }
  const [q, w, other] = state.players
  let seq = 0
  function send(p: Character, data: Partial<Control>) {
    game.input(p.id, { epoch: p.epoch, seq: ++seq, x: 0, y: 0, ...data })
  }
  return { ...game, adjustIq, send, advance, q, w, other }
}

function playground(queen: string[] = [], worker: string[] = [], twist = 'classic') {
  const game = match(3, queen, worker, twist)
  const { state, q, w, other } = game
  const { arena } = state
  arena.platforms.length = 1
  arena.hive = { x: 27, y: 9, w: 1, h: 1 }
  state.berries.length = 0
  const floor = arena.platforms[0].y
  Object.assign(q, { x: 18, y: 5 })
  Object.assign(w, { x: 4, y: floor - halfHeight(w) })
  Object.assign(other, { x: 22, y: floor - halfHeight(other) })
  function berry(x: number, y: number, vx = 0, vy = 0) {
    const b = { x, y, vx, vy }
    state.berries.push(b)
    return b
  }
  return { ...game, floor, berry }
}

it.each([3, 4, 5, 6, 7, 8])('starts %i players clear of solids with enough berries', (count) => {
  const { state } = match(count, [], ['small', 'small'])
  expect(state.berries.length).toBeGreaterThanOrEqual(state.goal)
  for (const p of state.players) expect(clear(state.arena, p, halfWidth(p), halfHeight(p))).toBe(true)
  for (const b of state.berries) expect(clearBall(state.arena, b, berryRadius)).toBe(true)
})

it('rejects malformed controls and keeps reliable jumps across newer steering and duplicate edges', () => {
  const { w, q, input, send, step, advance, reset } = playground()
  for (const m of [
    null,
    { x: NaN },
    { x: 2 },
    { y: Infinity },
    { seq: 1.5 },
    { epoch: 0 },
    { action: 'dash' },
    { jumpHeld: 0 },
  ])
    input(w.id, m && { epoch: 1, seq: 10, x: 1, y: 0, ...m })
  send(q, { x: 1, action: 'jump' })
  step()
  expect([q.vx, w.vx]).toEqual([0, 0])
  send(w, { seq: 5, x: 1, jumpHeld: true })
  send(w, { seq: 3, x: -1, action: 'jump' })
  step()
  expect(w.vx).toBe(0.5)
  expect(w.vy).toBe(-14)
  advance(60)
  send(w, { seq: 3, x: -1, action: 'jump' })
  step()
  expect(w.grounded).toBe(true)
  reset(w)
  send(w, { epoch: 1, seq: 6, x: 1, action: 'jump' })
  step()
  expect([w.epoch, w.vx, w.vy]).toEqual([2, 0, 0])
})

it('uses the measured 60 Hz full jump, tap cut-off, coyote window and wish multipliers', () => {
  function rise(held: boolean, twist = 'classic', wishes: string[] = []) {
    const { w, send, step } = playground([], wishes, twist)
    const start = w.y
    send(w, { action: 'jump', jumpHeld: held })
    let top = start
    for (let i = 0; i < hz; i++) {
      step()
      top = Math.min(top, w.y)
    }
    return start - top
  }
  expect(rise(true)).toBeCloseTo(3.834, 3)
  expect(rise(false)).toBeLessThan(1)
  expect(rise(true, 'heavy')).toBeCloseTo(3.654, 3)
  expect(rise(true, 'classic', ['spring', 'spring'])).toBeGreaterThan(5)
  for (const elapsed of [3, 4]) {
    const { w, send, advance, step } = playground()
    w.y = 10
    advance(elapsed)
    send(w, { action: 'jump', jumpHeld: true })
    step()
    expect(w.vy < 0).toBe(elapsed === 3)
  }
})

it('blocks thin solid faces in either direction and wraps through the sides', () => {
  const { state } = playground()
  const a = state.arena
  a.platforms.push({ x: 0.5, y: 4, w: 0.01, h: 3 })
  const point = { x: a.width - 0.2, y: 6 }
  expect(move(a, point, 0.2, 0.2, 3, 0).wall).toBe(true)
  expect(point.x).toBeCloseTo(0.3)
  expect(move(a, point, 0.2, 0.2, -2, 0).wall).toBe(false)
  expect(point.x).toBeCloseTo(a.width - 1.7)
  Object.assign(point, { x: 0.5, y: 9 })
  expect(move(a, point, 0.2, 0.2, 0, -10).vertical).toBe(true)
  expect(point.y).toBeCloseTo(7.2)
})

it('steers freely, exhausts a finite flight, glides and refills on landing', () => {
  for (const wings of [0, 2]) {
    const { q, send, advance, step } = playground(Array(wings).fill('wings'))
    send(q, { x: 1, y: 1 })
    advance(15)
    expect(Math.hypot(q.vx, q.vy)).toBeCloseTo(6)
    send(q, {})
    advance(3 * hz * (1 + 0.25 * wings) - 15)
    expect(q.flight).toBeCloseTo(0)
    step()
    expect(q.vy).toBeGreaterThan(0)
    advance(100)
    expect([q.grounded, q.flight]).toEqual([true, 1])
  }
})

it('locks the press direction before release, including a diagonal, and applies cooldown once', () => {
  const { q, send, advance } = playground(['reach', 'quick', 'quick'], [], 'overdrive')
  send(q, { seq: 2 })
  send(q, { seq: 1, x: -1, y: 1, action: 'dash' })
  advance(36)
  expect(Math.hypot(q.x - 18, q.y - 5)).toBeCloseTo(9.6)
  expect(q.cooldown).toBe(8)
  send(q, { seq: 3, action: 'dash' })
  advance(8)
  expect([q.dash, q.cooldown, q.vx, q.vy]).toEqual([0, 0, 0, 0])
  send(q, { seq: 3, action: 'dash' })
  advance(1)
  expect(q.dash).toBe(0)
})

it('stops at a wall and cannot strike a Worker through it', () => {
  const { q, w, send, step, state } = playground(['mines', 'mines'])
  state.arena.platforms.push({ x: 18.3, y: 3, w: 0.05, h: 4 })
  Object.assign(w, { x: 18.65, y: 5 })
  send(q, { action: 'dash', x: 1 })
  step()
  expect([w.out, q.dash, q.cooldown]).toEqual([0, 0, 18])
  expect(state.bombs).toHaveLength(2)
  for (const b of state.bombs) expect(clearBall(state.arena, b, bombRadius)).toBe(true)
})

it('picks up automatically, passes to a teammate and scores only the carried berry', () => {
  const { send, state, step, advance, berry, floor, w, other } = playground()
  const b = berry(w.x, floor - berryRadius)
  step()
  expect(w.carrying).toBe(true)
  expect(state.berries[0].carrier).toBe(w.id)
  other.x = 9.6
  send(w, { x: 1, action: 'throw' })
  advance(44)
  expect(w.carrying).toBe(false)
  expect(other.carrying).toBe(true)
  state.arena.hive = { x: other.x - 0.2, y: other.y, w: 0.4, h: 0.4 }
  step()
  expect(state.score).toBe(0)
  state.arena.hive = { x: b.x - 0.1, y: b.y, w: 0.1, h: 0.1 }
  step()
  expect([other.carrying, state.score, state.berries.length]).toEqual([false, 1, 0])
})

it('applies a 13 degree throw, inherits 75% of running velocity, and respects early jump lift', () => {
  const { send, w, step, advance, berry, floor } = playground()
  const b = berry(w.x, floor - berryRadius)
  send(w, { x: 1 })
  advance(14)
  send(w, { action: 'jump', x: 1 })
  send(w, { action: 'throw', x: 1 })
  step()
  expect(b.vx).toBeCloseTo((11 * Math.cos((13 * Math.PI) / 180) + 0.75 * 7) * (1 - 0.8 / hz))
  expect(b.vy).toBeCloseTo(-9 + (10 + 0.8 * 9) / hz)
})

it('awards one hit per throw, stacks IQ and scales the knockback with both builds', () => {
  function hit(worker: string[], queen: string[] = []) {
    const { send, w, q, step, berry, floor, adjustIq } = playground(queen, [
      'bullseye',
      'bullseye',
      ...worker,
    ])
    berry(w.x, floor - berryRadius)
    Object.assign(q, { x: 7, y: w.y - 1 })
    step()
    send(w, { action: 'throw' })
    for (let i = 0; i < 40 && !adjustIq.mock.calls.length; i++) step()
    const speed = q.vx
    for (let i = 0; i < 30; i++) step()
    expect(adjustIq).toHaveBeenCalledExactlyOnceWith(w.id, 10)
    return speed
  }
  const base = hit([])
  expect(base).toBeGreaterThan(0)
  expect(hit(['impact'])).toBeCloseTo(1.4 * base)
  expect(hit([], ['armor'])).toBeCloseTo(0.75 * base)
})

it('kicks loose berries for both the Queen and a Worker already carrying', () => {
  for (const genie of [true, false]) {
    const { q, w, send, berry, step, floor, advance } = playground()
    const actor = genie ? q : w
    Object.assign(actor, { y: floor - halfHeight(actor), grounded: true })
    const b = berry(actor.x + 1, floor - berryRadius)
    if (!genie) berry(w.x, floor - berryRadius)
    step()
    send(actor, { x: 1 })
    advance(14)
    expect(b.vx).toBeGreaterThan(0)
    expect(b.vy).toBeLessThan(0)
    expect(actor.carrying).toBe(!genie)
  }
})

it('ricochets off scenery, other berries and live bombs', () => {
  for (const twist of ['classic', 'pinball']) {
    const { berry, floor, step } = playground([], [], twist)
    const b = berry(11, floor - berryRadius - 0.01, 0, 10)
    step()
    expect(b.vy).toBeCloseTo(-(10 + 2 / hz) * (twist === 'pinball' ? 0.8 : 0.4))
  }
  for (const bomb of [true, false]) {
    const { berry, step, state } = playground()
    const b = berry(11, 7, 12)
    const other = { x: 11.55, y: 7, vx: 0, vy: 0, fuse: 60 }
    if (bomb) state.bombs.push(other)
    else state.berries.push(other)
    step()
    expect(other.vx).toBeGreaterThan(11)
    expect(b.vx).toBeCloseTo(0, 1)
  }
})

it('spaces stacked bombs along a dash, blasts only loose berries and expires visuals', () => {
  const { state, send, q, advance, step, w, berry, floor } = playground(['mines', 'mines'], [], 'bombs')
  send(q, { x: 1, action: 'dash' })
  advance(18)
  expect(state.bombs).toHaveLength(3)
  expect(new Set(state.bombs.map((b) => b.x)).size).toBe(3)
  advance(42)
  expect(state.blasts).toHaveLength(0)
  const b = berry(w.x + 1, floor - berryRadius)
  Object.assign(state.bombs[0], { x: w.x, y: floor - bombRadius })
  step()
  expect(state.blasts).toHaveLength(1)
  expect(b.vx).toBeGreaterThan(10)
  expect([w.out, w.vx]).toEqual([0, 0])
  advance(60)
  expect([state.blasts.length, state.bombs.length]).toEqual([0, 0])
})

it('only a dash kills, releases carried berries, charges death IQ once and clears old inputs', () => {
  const { state, send, w, q, step, advance, berry, floor, adjustIq } = playground([], ['rush', 'rush'])
  berry(w.x, floor - berryRadius)
  Object.assign(q, { x: w.x, y: floor - halfHeight(q) })
  step()
  expect([w.out, w.carrying]).toEqual([0, true])
  send(q, { x: 1, action: 'dash' })
  step()
  expect([w.epoch, w.out, w.carrying]).toEqual([2, 7 * hz, false])
  expect(state.berries[0].carrier).toBeUndefined()
  send(w, { x: 1 })
  advance(7 * hz)
  expect([w.epoch, w.out, w.protection, w.vx]).toEqual([3, 0, 132, 0])
  send(w, { x: 1, epoch: 2 })
  Object.assign(q, { x: w.x, y: w.y })
  send(q, { x: 1, action: 'dash' })
  step()
  expect([w.out, w.vx]).toEqual([0, 0])
  expect(adjustIq).toHaveBeenCalledExactlyOnceWith(w.id, -10)
  expect(respawnTicks(8, hz)).toBe(20 * hz)
})

it('resolves the first decisive substep, scoring a simultaneous delivery first, and freezes', () => {
  for (const simultaneous of [true, false]) {
    const { q, w, other, state, send, step, berry, advance } = playground()
    Object.assign(w, { x: q.x + 0.5, y: q.y })
    other.out = 2
    state.goal = 1
    berry(27 - berryRadius - (simultaneous ? 0.05 : 0.16), 9.5, 18)
    send(q, { action: 'dash', x: 1 })
    step()
    expect(state.winner).toBe(simultaneous ? 'humans' : 'genie')
    const last = structuredClone(state)
    send(w, { x: 1 })
    advance(100)
    expect(state).toEqual(last)
  }
})

it('keeps a blocked throw in hand without spending cooldown, even with a half-size Worker', () => {
  const { state, send, w, step, berry, floor } = playground([], ['small', 'small', 'small'])
  expect(w.size).toBe(0.5)
  const b = berry(w.x, floor - berryRadius)
  state.arena.platforms.push({ x: w.x - 1, y: w.y - 0.7, w: 2, h: 0.3 })
  step()
  send(w, { action: 'throw' })
  step()
  expect([w.cooldown, w.carrying, state.berries.length]).toEqual([0, true, 1])
  expect(clearBall(state.arena, b, berryRadius)).toBe(true)
  state.arena.platforms.pop()
  send(w, { action: 'throw' })
  step()
  expect(w.carrying).toBe(false)
})

it.each(['classic', 'overdrive'])(
  'counts the exact throw interval and rejects stale presses in %s',
  (twist) => {
    const { w, send, advance, step, berry, floor } = playground([], ['pitch'], twist)
    const b = berry(w.x, floor - berryRadius)
    step()
    send(w, { action: 'throw' })
    step()
    expect(b.vx).toBeCloseTo(1.25 * 11 * Math.cos((13 * Math.PI) / 180) * (1 - 0.8 / hz))
    berry(w.x, floor - berryRadius)
    advance((twist === 'overdrive' ? 40 : 60) - 2)
    expect([w.carrying, w.cooldown]).toEqual([true, 1])
    send(w, { action: 'throw', seq: 4 })
    step()
    send(w, { action: 'throw', seq: 4 })
    step()
    expect([w.carrying, w.cooldown]).toEqual([true, 0])
    send(w, { action: 'throw', seq: 5 })
    step()
    expect(w.carrying).toBe(false)
  },
)

it('keeps berries and players clear of solids and conserves fruit through stacked wishes', () => {
  for (const twist of ['classic', 'heavy', 'pinball', 'overdrive', 'bombs']) {
    const { state, send, step, q } = match(
      8,
      ['mines', 'reach', 'swift'],
      ['rush', 'sprint', 'small', 'small', 'spring'],
      twist,
    )
    const count = state.berries.length
    for (let t = 0; t < 180; t++) {
      if (t % 12 === 0)
        for (const p of state.players) {
          const action = p === q ? 'dash' : p.carrying ? 'throw' : 'jump'
          send(p, { action, jumpHeld: true, x: p.index % 2 ? 1 : -1, y: p === q ? Math.sin(t) : 0 })
        }
      step()
      expect(state.berries.length + state.score).toBe(count)
      expect(state.berries.filter((b) => b.carrier !== undefined).length).toBe(
        state.players.filter((p) => p.carrying).length,
      )
      expect(state.berries.every((b) => clearBall(state.arena, b, berryRadius))).toBe(true)
      expect(state.bombs.every((b) => clearBall(state.arena, b, bombRadius))).toBe(true)
      expect(state.players.every((p) => clear(state.arena, p, halfWidth(p), halfHeight(p)))).toBe(true)
    }
  }
})

it('sweeps past a ledge corner and reflects a grazing hit along its radial normal', () => {
  const { state, berry } = playground()
  const { arena } = state
  arena.platforms.push({ x: 10, y: 10, w: 0.01, h: 1 })
  const miss = berry(9, 10 - berryRadius * 0.9, 10)
  moveBall(arena, miss, berryRadius, 0.08)
  expect([miss.vx, miss.vy]).toEqual([10, 0])
  const hit = berry(9, 10 - berryRadius * 0.6, 10)
  moveBall(arena, hit, berryRadius, 0.1)
  // Contact normal (-0.8, -0.6), inward speed 8 and restitution 0.4.
  expect(hit.vx).toBeCloseTo(10 - 1.4 * 8 * 0.8)
  expect(hit.vy).toBeCloseTo(-1.4 * 8 * 0.6)
  expect(clearBall(arena, hit, berryRadius)).toBe(true)
  const fast = berry(9, 10.5, 20)
  moveBall(arena, fast, berryRadius, 0.1)
  expect(fast.vx).toBeCloseTo(-8)
  expect(fast.x).toBeLessThan(10 - berryRadius)
})

it('keeps the floor solid through the horizontal seam in both directions', () => {
  const { state, berry, floor } = playground()
  for (const sign of [1, -1]) {
    const ball = berry(
      sign === 1 ? state.arena.width - 0.01 : 0.01,
      floor - berryRadius - 0.05,
      sign * 10,
      10,
    )
    moveBall(state.arena, ball, berryRadius, 0.01)
    expect(ball.vy).toBeCloseTo(-4)
    expect(ball.y).toBeCloseTo(floor - berryRadius - 0.02)
    expect(ball.x).toBeCloseTo(sign === 1 ? 0.09 : state.arena.width - 0.09)
  }
})
