import { it, expect, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createArena, drop, hz } from '../src/showdown/arena'
import { surfaceHeight, waveHeights } from '../src/showdown/waves'
import { startShowdown, type Frame } from '../src/showdown'
import type { Showdown } from '../src/showdown/types'

const STEP = 1 / hz
const roster = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  name: 'Seat ' + i,
  iq: 100,
  wishIds: [],
  genieousness: 0,
  hasOrangeHead: false,
}))

it('uses the live rim for collisions, metal throws and final water contact', () => {
  checkRim()
  checkWaterContact()
  checkFinalists()
  checkMomentum()
})

function checkRim() {
  const a = createArena(roster.slice(0, 4), '0', () => 0)
  a.step(1)
  const [p] = a.view.players
  p.x = a.view.radius - 0.01
  p.y = 0
  a.step(STEP)
  expect(a.view.players).toContain(p)
  expect(a.target({ x: p.x, y: 0 })).toBe(true)
  p.x = a.view.radius + 0.01
  a.step(STEP)
  expect(a.view.players).not.toContain(p)
  expect(a.target({ x: p.x, y: 0 })).toBe(false)
}

function checkWaterContact() {
  const a = createArena(roster.slice(0, 3), '0', () => 0)
  const [out, survivor] = a.view.players
  out.x = 1
  out.vx = 1
  a.step(STEP)
  expect(a.view.players).toEqual([survivor])
  expect(a.view.winner).toBeUndefined()
  const [fall] = a.view.falls
  expect(fall.seat).toBe(out.seat)
  expect(fall.splash).toBeGreaterThan(0.25)
  expect(fall.splash).toBeLessThan(0.4)
  function clearance(time: number) {
    const t = time - fall.start
    const water = surfaceHeight(
      fall.x + t * fall.vx,
      fall.y + t * fall.vy,
      waveHeights(Math.floor(time * 60)),
    )
    return 2 * fall.r - drop(t) - water
  }
  expect(clearance(fall.splash - STEP)).toBeGreaterThan(0)
  expect(clearance(fall.splash)).toBeLessThanOrEqual(0)
  a.steer(survivor.id, { x: 1, y: 1 })
  expect(survivor.steer).toEqual({ x: 0, y: 0 })
  expect(a.target({ x: 0, y: 0 })).toBe(false)
  const radius = a.view.radius
  a.step(fall.splash - 2 * STEP)
  expect(a.view.winner).toBeUndefined()
  a.step(STEP)
  expect(a.view.winner).toBe(survivor.id)
  expect(a.view.radius).toBe(radius)
}

function checkFinalists() {
  for (const roll of [0, 0.49, 0.5, 0.999]) {
    const a = createArena(roster.slice(0, 4), '0', () => roll)
    const [out, b, c] = a.view.players
    out.x = 2
    a.step(STEP)
    expect(a.view.winner).toBeUndefined()
    b.x = -2
    c.x = 2
    a.step(STEP)
    expect(a.view.winner).toBeUndefined()
    const lastSplash = Math.max(...a.view.falls.map((fall) => fall.splash))
    a.step(lastSplash - 3 * STEP)
    expect(a.view.winner).toBeUndefined()
    a.step(STEP)
    expect(a.view.winner).toBe(roll < 0.5 ? b.id : c.id)
  }
}
function checkMomentum() {
  const a = createArena(roster.slice(0, 4), '0', () => 0)
  const [b, c] = a.view.players
  Object.assign(b, { x: -0.09, y: 0, mass: 2, vx: 1 })
  Object.assign(c, { x: 0.09, y: 0, mass: 1, vx: -1 })
  a.step(STEP)
  expect(c.vx).toBeGreaterThan(-b.vx)
  a.steer(b.id, { x: 1, y: 1 })
  expect(Math.hypot(b.steer.x, b.steer.y)).toBeCloseTo(1)
  a.clear()
  expect(b.steer).toEqual({ x: 0, y: 0 })
}

it('protects the arena from other seats, replays, stale controls and duplicate finishes', () => {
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
    options: defaults,
    now: () => now,
    random: () => 0.5,
    send: (id, f) => frames.set(id, f as Frame),
    finish,
  }
  try {
    const opening = startShowdown({ ...deps, genieId: '' })
    expect(frames.size).toBe(8)
    for (const data of frames.values()) {
      expect(data.genieSeat).toBe(0)
      expect(data.cooldown).toBeUndefined()
      expect(data.arena.players).toHaveLength(8)
    }
    // Invalid packets must not advance the steering sequence and lock out a real move.
    const ball = () => frames.get('0')!.arena.players.find((player) => player.id === '0')!
    const start = ball().x
    const move = { kind: 'steer', x: 1, y: 0, seq: 1, epoch: 0 }
    opening.input!('0', { ...move, seq: 99, y: 2 })
    opening.input!('0', { ...move, seq: 98, kind: 'target' })
    opening.input!('0', move)
    opening.input!('0', { ...move, x: -1 })
    now = 100
    frame()
    expect(ball().x).toBeGreaterThan(start)
    opening.stop!()
    now = 0
    frames.clear()
    const live = startShowdown(deps)
    const drop = { kind: 'target', y: 0, seq: 1, epoch: 0, x: 0.5 }
    live.input!('0', drop)
    live.input!('0', drop)
    live.input!('1', { ...drop, seq: 2 })
    now = 100
    frame()
    expect(frames.get('0')?.arena.metal).toHaveLength(0)
    expect(frames.get('1')?.genieSeat).toBe(1)
    expect(frames.get('1')).not.toHaveProperty('cooldown')
    expect(frames.get('1')?.arena.players[0]).not.toHaveProperty('steer')
    live.paused!(true)
    live.reconnect!('0')
    expect(frames.get('0')?.epoch).toBe(1)
    live.paused!(false)
    live.input!('0', { ...drop, seq: 2 })
    now = 8100
    frame()
    expect(frames.get('0')?.arena.metal).toHaveLength(0)
    now = 19350
    frame()
    const falling = frames.get('1')!
    expect(falling.arena.players).toHaveLength(0)
    expect(falling.arena.falls).toHaveLength(7)
    expect(finish).not.toHaveBeenCalled()
    live.paused!(true)
    live.reconnect!('1')
    expect(frames.get('1')?.arena.falls).toEqual(falling.arena.falls)
    live.paused!(false)
    const splash = Math.max(...falling.arena.falls.map((fall) => fall.splash))
    now = splash * 1000 - 1
    frame()
    expect(finish).not.toHaveBeenCalled()
    now = splash * 1000 + 1
    frame()
    expect(finish).toHaveBeenCalledOnce()
    for (const { arena } of frames.values()) {
      expect(arena.winner).toBe(finish.mock.calls[0][0].winner)
      expect(arena.players.length).toBeLessThanOrEqual(1)
    }
    live.stop!()
    frame()
    expect(finish).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
