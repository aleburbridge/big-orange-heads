import { expect, it, vi } from 'vitest'
import options from '../../../spec/big-orange-heads-options.json'
import { createMatch, hz, type Cue } from './simulation'
import type { Emit } from './events'
import { findSlot, hiveSlots } from './hive'
import { berryRadius, bombRadius, clear, clearBall, halfHeight, halfWidth } from './physics'
import type { Character, Control } from './types'
import { canTake } from '../../wishes'
import { build, respawnTicks, wishes } from './wishes'

function match(count = 3, queen: string[] = [], worker: string[] = [], twist = 'classic', emit?: Emit) {
  const adjustIq = vi.fn()
  const players = Array.from({ length: count }, (_, index) => ({
    id: String(index),
    name: 'Seat ' + index,
    iq: 100,
    hasOrangeHead: false,
    wishIds: index === 0 ? queen : index === 1 ? worker : [],
  }))
  const game = createMatch({ players, genieId: '0', random: () => 0.5, options, adjustIq, twist }, emit)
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

function playground(queen: string[] = [], worker: string[] = [], twist = 'classic', emit?: Emit) {
  const game = match(3, queen, worker, twist, emit)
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

it('picks up automatically, passes to a teammate and scores only the carried berry', () => {
  const { send, state, step, advance, berry, floor, w, other, adjustIq } = playground()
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
  advance(5)
  expect(adjustIq).toHaveBeenCalledExactlyOnceWith(other.id, 2, 'Berries Deposited')
})

it('snaps a throw into the open hole it reaches and lets misses and repeat shots pass through', () => {
  for (const offset of [0.17, 0.18]) {
    const cues: Cue[] = []
    const { state, w, floor, berry, send, step, advance, adjustIq } = playground([], [], 'classic', (cue) =>
      cues.push(cue),
    )
    // Place the first hole on the lower row just above the apex of a running throw.
    const { hive } = state.arena
    Object.assign(hive, { w: 3, h: 3.27 })
    const hole = hiveSlots(hive, state.goal)[3]
    hive.x += 5.92 - hole.x
    hive.y += floor - 1.618 - offset - hole.y
    const b = berry(w.x, floor - berryRadius)
    step()
    send(w, { action: 'throw', x: 1 })
    step()
    expect(cues).toContain('throw')
    advance(12)
    const hit = offset === 0.17
    expect(state.filled).toEqual(hit ? [3] : [])
    expect(state.berries).toEqual(hit ? [] : [b])
    if (hit) {
      berry(5.92, floor - 1.618 - offset, 11)
      step()
      expect(state.berries).toHaveLength(1)
      expect(adjustIq).toHaveBeenCalledExactlyOnceWith(w.id, 2, 'Berries Deposited')
    } else {
      expect(adjustIq).not.toHaveBeenCalled()
    }
    expect(cues.filter((cue) => cue === 'score')).toHaveLength(hit ? 1 : 0)
  }
})

it('captures a loose berry already inside the snap radius before it moves away', () => {
  const { state, berry, step } = playground()
  const [hole] = hiveSlots(state.arena.hive, state.goal)
  berry(hole.x - 0.17, hole.y, -20)
  step()
  expect(state.filled).toEqual([0])
  expect(state.berries).toHaveLength(0)
})

it('uses an inclusive squared centre distance across the horizontal seam', () => {
  const slots = [{ x: 0, y: 0 }]
  expect(findSlot(slots, [], { x: Math.sqrt(0.03), y: 0 }, 10)).toBe(0)
  expect(findSlot(slots, [], { x: 9.9, y: 0.14 }, 10)).toBe(0)
  expect(findSlot(slots, [], { x: 9.9, y: 0.15 }, 10)).toBe(-1)
})

it('keeps hive credit on a kicked berry after it slows down, without paying for untouched fruit', () => {
  const cues: Cue[] = []
  const { w, floor, berry, step, send, advance, state, adjustIq } = playground([], [], 'classic', (cue) =>
    cues.push(cue),
  )
  berry(w.x, floor - berryRadius)
  step()
  const kicked = berry(w.x + 2, floor - berryRadius)
  send(w, { x: 1 })
  for (let i = 0; i < 30 && !cues.includes('kick'); i++) step()
  expect(cues).toContain('kick')
  expect(w.carrying).toBe(true)
  send(w, { x: 0 })
  const slots = hiveSlots(state.arena.hive, state.goal)
  Object.assign(kicked, { x: slots[0].x, y: slots[0].y, vx: 0, vy: 0 })
  berry(slots[2].x, slots[2].y)
  advance(3)
  expect(state.score).toBe(2)
  expect(adjustIq).toHaveBeenCalledExactlyOnceWith(w.id, 2, 'Berries Deposited')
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
  expect(adjustIq.mock.calls).toEqual([
    [w.id, -15, 'Worker down'],
    [w.id, -10, 'First to die'],
  ])
  advance(140)
  Object.assign(q, { x: w.x, y: w.y })
  send(q, { x: 1, action: 'dash' })
  step()
  expect(w.out).toBe(7 * hz)
  expect(adjustIq).toHaveBeenCalledTimes(3)
  expect(adjustIq).toHaveBeenLastCalledWith(w.id, -15, 'Worker down')
  expect(respawnTicks(8, hz)).toBe(30 * hz)
})

it('resolves the first decisive substep, scoring a simultaneous delivery first, and freezes', () => {
  for (const simultaneous of [true, false]) {
    const { q, w, other, state, send, step, berry, advance } = playground()
    Object.assign(w, { x: q.x + 0.5, y: q.y })
    other.out = 2
    state.goal = 1
    const [hole] = hiveSlots(state.arena.hive, state.goal)
    berry(hole.x - Math.sqrt(0.03) - (simultaneous ? 0.05 : 0.16), hole.y, 18)
    send(q, { action: 'dash', x: 1 })
    step()
    expect(state.winner).toBe(simultaneous ? 'humans' : 'genie')
    const last = structuredClone(state)
    send(w, { x: 1 })
    advance(100)
    expect(state).toEqual(last)
  }
})

it('keeps berries and players clear of solids and conserves fruit through stacked wishes', () => {
  for (const twist of ['classic', 'heavy', 'pinball', 'overdrive', 'bombs']) {
    const { state, send, step, q } = match(
      8,
      ['mines', 'reach', 'swift'],
      ['rush', 'sprint', 'small', 'spring'],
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

it('keeps the Queen airborne and responsive beyond the Worker flight limit', () => {
  const { q, send, advance } = playground()
  const height = q.y
  advance(10 * hz)
  expect(q.y).toBe(height)
  expect(q.grounded).toBe(false)
  send(q, { y: -1 })
  advance(12)
  expect(q.vy).toBeCloseTo(-6)
  send(q, { y: -1, action: 'dash' })
  advance(1)
  expect([q.dashX, q.dashY]).toEqual([0, -1])
})

it.each(['classic', 'grounded'])('dashes along the ground in the facing direction in %s', (twist) => {
  for (const facing of [-1, 1]) {
    const { q, w, other, floor, send, step, advance } = playground([], [], twist)
    Object.assign(q, { y: floor - halfHeight(q), facing, grounded: true })
    w.x = q.x + facing * 3
    other.x = 4
    const start = q.x
    send(q, { action: 'dash', y: 1 })
    step()
    expect([q.dashX, q.dashY]).toEqual([facing, 0])
    advance(17)
    expect(q.x).toBeCloseTo(start + facing * 4.8)
    expect(q.grounded).toBe(true)
    expect(q.cooldown).toBe(18)
    expect(w.out).toBeGreaterThan(0)
  }
})

it('uses Worker jump hold and gravity without flight, air jumps or vertical steering in Grounded', () => {
  const rise = (held: boolean) => {
    const heard: Cue[] = []
    const { q, w, other, floor, send, step, advance } = playground([], [], 'grounded', (cue) =>
      heard.push(cue),
    )
    q.y = floor - halfHeight(q)
    other.x = w.x + 1
    send(q, { y: -1 })
    advance(12)
    expect(q.grounded).toBe(true)
    const y = q.y
    send(q, { action: 'jump', jumpHeld: held, y: -1 })
    let highest = 0
    for (let i = 0; i < 150; i++) {
      if (i === 20) send(q, { action: 'jump', jumpHeld: true, y: -1 })
      step()
      highest = Math.max(highest, y - q.y)
    }
    expect([q.grounded, q.flight, q.vy]).toEqual([true, 0, 0])
    expect(heard).toEqual(['jump', 'land'])
    return highest
  }
  expect(rise(true)).toBeGreaterThan(rise(false))
})

it('exhausts flight after exactly three seconds plus 500 ms per Endurance copy', () => {
  for (const copies of [0, 1, 2, 3]) {
    const { w, send, step, advance } = playground([], ['flight', ...Array(copies).fill('stamina')])
    const duration = 180 + 30 * copies
    send(w, { y: -1 })
    advance(duration - 1)
    expect(w.flight).toBeCloseTo(1 / duration)
    step()
    expect(w.flight).toBe(0)
    advance(25)
    expect(w.vy).toBeCloseTo(10)
    for (let i = 0; i < 120 && !w.grounded; i++) step()
    expect([w.grounded, w.flight]).toEqual([true, 1])
  }
})

it('scales the Worker upgrades from their base values and offers Fun Size only once', () => {
  const worker = build(false, [
    'flight',
    'tailwind',
    'tailwind',
    'plummet',
    'plummet',
    'pitch',
    'pitch',
    'impact',
    'impact',
    'small',
    'sprint',
    'sprint',
    'spring',
    'spring',
  ])
  expect(worker).toMatchObject({
    speed: 1.5,
    size: 0.75,
    jump: 2,
    throwSpeed: 2,
    power: 2,
    airspeed: 2,
    fall: 2,
  })
  const small = wishes('humans').find((wish) => wish.id === 'small')!
  expect(canTake(small, ['small'], 2)).toBe(false)
  expect(build(true, ['swift', 'swift', 'armor', 'armor', 'quick', 'quick'])).toMatchObject({
    speed: 2,
    resistance: 0.25,
    cooldown: 0.7 ** 2,
  })
})

it('raises the actual jump apex and lets stacked Fastballs exceed the ordinary speed limit', () => {
  function peak(copies: number) {
    const { w, send, step } = playground([], Array(copies).fill('spring'))
    const start = w.y
    send(w, { action: 'jump', jumpHeld: true })
    do step()
    while (w.vy < 0)
    return start - w.y
  }
  expect(peak(1)).toBeCloseTo(1.5 * peak(0), 3)
  expect(peak(2)).toBeCloseTo(2 * peak(0), 3)
  const { w, floor, berry, send, step } = playground([], ['pitch', 'pitch', 'pitch'])
  const b = berry(w.x, floor - berryRadius)
  step()
  send(w, { action: 'throw', x: 1 })
  step()
  expect(b.vx).toBeCloseTo((11 * 2.5 * Math.cos((13 * Math.PI) / 180) + 0.75 * w.vx) * (1 - 0.8 / hz))
})

it('charges Brain Dowery on every knockout and keeps the first-death penalty separate', () => {
  const { w, q, step, advance, send, adjustIq } = playground(['tax', 'tax'], ['rush'])
  for (let i = 0; i < 2; i++) {
    Object.assign(q, { x: w.x, y: w.y })
    send(q, { action: 'dash', x: 1 })
    step()
    expect(w.out).toBe(420)
    advance(w.out + 140)
  }
  expect(adjustIq.mock.calls).toEqual([
    [w.id, -20, 'Worker down'],
    [w.id, -10, 'First to die'],
    [w.id, -20, 'Worker down'],
  ])
})

it('boosts thrown berry rebounds with Bouncy Balls and keeps Rubber Soles specific to kicks', () => {
  function rebound(wishes: string[], twist = 'classic') {
    const { w, floor, state, berry, step, send } = playground([], wishes, twist)
    state.arena.platforms.push({ x: w.x + 1.25, y: floor - 4, w: 1, h: 4 })
    const b = berry(w.x, floor - berryRadius)
    step()
    send(w, { action: 'throw', x: 1 })
    step()
    for (let i = 0; i < 10 && b.vx > 0; i++) step()
    return -b.vx
  }
  const base = rebound([])
  expect(base).toBeGreaterThan(0)
  expect(rebound(['rubber'])).toBeCloseTo(base)
  expect(rebound(['bouncy'])).toBeCloseTo(2 * base)
  expect(rebound(['bouncy', 'bouncy'])).toBeCloseTo(3 * base)
  expect(rebound(['bouncy'], 'pinball')).toBeCloseTo(4 * base)
  expect(rebound(['bouncy', 'bouncy'], 'pinball')).toBeGreaterThan(20)
})

it('applies Heavy Pulp and Royal Jelly to the actual impact on the Queen', () => {
  function knockback(queen: string[], worker: string[]) {
    const { q, w, floor, berry, send, step } = playground(queen, worker)
    berry(w.x, floor - berryRadius)
    step()
    Object.assign(q, { x: w.x + 1.5, y: w.y - 0.9 })
    send(w, { action: 'throw', x: 1 })
    for (let i = 0; i < 10 && !q.vx; i++) step()
    return q.vx
  }
  const base = knockback([], [])
  expect(base).toBeGreaterThan(0)
  expect(knockback([], ['impact'])).toBeCloseTo(1.5 * base)
  expect(knockback(['armor', 'armor'], ['impact'])).toBeCloseTo(0.375 * base)
})

it('scales the Queen collider and keeps the larger Queen clear of the hive ledge', () => {
  for (const twist of ['classic', 'grounded']) {
    const base = match(3, [], [], twist).q
    for (let seats = 3; seats <= 8; seats++) {
      const { q, state } = match(seats, ['size', 'size'], [], twist)
      expect(q.size).toBe(1.5)
      expect(halfHeight(q)).toBeCloseTo(halfHeight(base) * 1.5)
      expect(halfWidth(q)).toBeCloseTo(halfWidth(base) * 1.5)
      expect(clear(state.arena, q, halfWidth(q), halfHeight(q))).toBe(true)
      if (twist === 'grounded')
        expect(q.y + halfHeight(q)).toBeCloseTo(state.arena.hive.y + state.arena.hive.h)
    }
  }
})

it('buffers a second dash, recharges one at a time and keeps the cooldown above zero', () => {
  const { q, send, step, advance, state } = playground(['charge', 'charge', 'mines'], [], 'bombs')
  const dash = () => send(q, { action: 'dash', x: 1 })
  dash()
  step()
  expect([q.dash, q.charges]).toEqual([17, 2])
  dash()
  advance(18)
  expect([q.dash, q.charges, q.cooldown]).toEqual([17, 1, 17])
  dash()
  advance(17)
  expect([q.dash, q.charges, q.cooldown]).toEqual([0, 2, 18])
  step()
  expect([q.dash, q.charges]).toEqual([17, 1])
  advance(17)
  expect([q.charges, q.cooldown]).toEqual([2, 18])
  expect(state.bombs.map((b) => b.large)).toEqual([true, false, true, false, true, false])
  advance(18)
  expect([q.charges, q.cooldown]).toEqual([3, 0])
  const fast = playground(Array(20).fill('quick'))
  fast.send(fast.q, { action: 'dash', x: 1 })
  fast.advance(18)
  expect([fast.q.charges, fast.q.cooldown]).toEqual([0, 1])
  fast.step()
  expect(fast.q.charges).toBe(1)
})

it('pulls Workers and loose berries across the seam with a weaker pull farther away', () => {
  function speed(copies: number) {
    const { state, q, w, berry, step } = playground(Array(copies).fill('orbit'))
    q.x = 1
    Object.assign(w, { x: state.arena.width - 1, y: q.y })
    const near = berry(q.x + 2, q.y)
    const far = berry(q.x + 6, q.y)
    step()
    return [w.vx, -near.vx, -far.vx]
  }
  const [worker, near, far] = speed(1)
  expect(worker).toBeGreaterThan(0)
  expect(near).toBeGreaterThan(0)
  expect(Math.abs(far)).toBe(0)
  const [, extendedNear, extendedFar] = speed(2)
  expect(extendedFar).toBeGreaterThan(0)
  expect(extendedFar).toBeLessThan(extendedNear)
})

it('launches a burning berry along a dash, passes shields and knocks out only the first exposed Worker', () => {
  const { state, q, w, other, send, step, advance, berry, adjustIq } = playground(['fireball', 'tax'])
  const b = berry(q.x + 0.4, q.y)
  Object.assign(w, { x: q.x + 2, y: q.y, protection: 60 })
  Object.assign(other, { x: q.x + 7, y: q.y - 0.9 })
  send(q, { action: 'dash', x: 1 })
  step()
  expect(b.vx).toBeGreaterThan(30)
  expect(state.berries[0].burning).toBe(true)
  advance(14)
  expect(w.out).toBe(0)
  expect(other.out).toBeGreaterThan(0)
  expect(state.berries[0].burning).toBeUndefined()
  expect(adjustIq.mock.calls).toEqual([
    [other.id, -10, 'Worker down'],
    [other.id, -10, 'First to die'],
  ])
})

it('extinguishes a Fireball after a slow rebound and preserves ordinary kicks without the wish', () => {
  for (const fireball of [true, false]) {
    const { state, q, send, step, advance, berry } = playground(fireball ? ['fireball'] : [])
    state.arena.platforms.push({ x: q.x + 3, y: 2, w: 1, h: 6 })
    berry(q.x + 0.4, q.y)
    send(q, { action: 'dash', x: 1 })
    step()
    expect(!!state.berries[0].burning).toBe(fireball)
    advance(6)
    expect(state.berries[0].burning).toBeUndefined()
  }
})
