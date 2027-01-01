import { afterEach, expect, it, vi } from 'vitest'
import { frame, phoneFrames } from '../src/arcade/geen/frame'
import { hiveSlots } from '../src/arcade/geen/hive'
import { between, monitor } from '../src/arcade/geen/monitor'
import { display, type Scene } from '../src/arcade/geen/render'
import { portrait } from '../src/genie/selection'
import { match } from './geen-play'

afterEach(() => vi.unstubAllGlobals())

it('shares detached arena arrays across eight phones and keeps the input epoch per seat', () => {
  const { state, reset } = match(8, 0, 'classic')
  reset(state.players[2])
  const forSeat = phoneFrames(state)
  const first = forSeat(state.players[0])
  for (const p of state.players) {
    const packet = forSeat(p)
    expect(packet.self).toBe(p.index)
    expect(packet.epoch).toBe(p.epoch)
    expect(packet.players).toBe(first.players)
    expect(packet.berries).toBe(first.berries)
    expect(packet.players[p.index]).not.toHaveProperty('epoch')
  }
  const x = first.players[0].x
  state.players[0].x += 5
  expect(first.players[0].x).toBe(x)
  expect(frame(state, state.players[0]).players[0].x).not.toBe(x)
})

function stage(loaded = true, self?: number, twist = 'classic', reduced = true) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) })
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = loaded ? 64 : 0
      width = 64
      height = 64
    },
  )
  const art: string[] = [],
    labels: string[] = []
  const berries: number[][] = []
  const flames: number[][] = []
  const bombs: number[] = []
  const ctx = {
    fillStyle: '',
    drawImage(img: HTMLImageElement, ...bounds: number[]) {
      art.push(img.src)
      if (img.src.endsWith('/berry.png')) berries.push(bounds)
      if (img.src.endsWith('/bombs.png')) bombs.push(bounds.at(-1)!)
    },
    fillText(name: string) {
      labels.push(name)
    },
    measureText(name: string) {
      return { width: name.length * 16 }
    },
    strokeText() {},
    fillRect(...bounds: number[]) {
      if (this.fillStyle === '#ffef77') flames.push(bounds)
    },
    translate() {},
    rotate() {},
    scale() {},
    save() {},
    restore() {},
  }
  const displayView = display({ getContext: () => ctx } as unknown as HTMLCanvasElement, twist, self)
  return {
    paint(field: Scene) {
      art.length = labels.length = berries.length = 0
      flames.length = bombs.length = 0
      displayView.draw(field)
    },
    count: (suffix: string) => art.filter((src) => src.endsWith(suffix)).length,
    art,
    berries,
    flames,
    bombs,
    labels,
  }
}

it('shows large Bomb Run bombs, charge counts and a fire trail on the TV and phone', () => {
  const { state } = match(3, 0, 'classic')
  const [queen, worker] = state.players
  Object.assign(queen, { capacity: 2, charges: 1, size: 1.25 })
  Object.assign(state.berries[0], { burning: true, vx: 36 })
  const bomb = { x: 5, y: 6, vx: 0, vy: 0, fuse: 40 }
  state.bombs.push(bomb, { ...bomb, large: true })
  const tv = stage(true, undefined, 'classic', false)
  const phone = stage(true, 1, 'classic', false)
  const still = stage()
  const draw = () => {
    tv.paint(state)
    still.paint(state)
    phone.paint(between(state.arena, frame(state, worker), undefined, 1))
  }
  draw()
  expect(tv.labels).toContain('DASH 1/2')
  expect(tv.bombs).toEqual([22, 33])
  expect(phone.bombs).toEqual(tv.bombs)
  expect(tv.flames.length).toBeGreaterThan(0)
  expect(phone.flames).toEqual(tv.flames)
  const first = tv.flames.slice()
  state.tick += 3
  draw()
  expect(tv.flames).not.toEqual(first)
  expect(still.flames).toEqual(first)
  delete state.berries[0].burning
  draw()
  expect(tv.flames).toHaveLength(0)
  expect(phone.flames).toHaveLength(0)
})

it('sleeps between Geen updates and wakes for the next snapshot without stacking draws', () => {
  const { state } = match(3, 0, 'classic')
  stage()
  let pending: FrameRequestCallback | undefined
  const win = {
    performance: { now: () => 0 },
    requestAnimationFrame(callback: FrameRequestCallback) {
      expect(pending).toBeUndefined()
      pending = callback
      return 1
    },
    cancelAnimationFrame() {
      pending = undefined
    },
  }
  const canvas = {
    ownerDocument: { defaultView: win },
    style: { setProperty() {} },
  } as unknown as HTMLCanvasElement
  const first = frame(state, state.players[1])
  const phone = monitor(canvas, first)
  function advance(now: number) {
    const draw = pending!
    pending = undefined
    draw(now)
  }
  expect(pending).toBeUndefined()
  phone.receive({ ...first, tick: 3 })
  advance(16)
  advance(50)
  expect(pending).toBeUndefined()
  phone.receive({ ...first, tick: 6 })
  phone.receive({ ...first, tick: 9 })
  expect(pending).toBeDefined()
  phone.paused(true)
  expect(pending).toBeUndefined()
  phone.paused(false)
  phone.receive({ ...first, tick: 12 })
  expect(pending).toBeDefined()
  phone.stop()
  expect(pending).toBeUndefined()
})

it('shows only the active Genie mask when a different seat takes the crown', () => {
  const tv = stage()
  for (const next of [0, 1]) {
    const { state } = match(8, next, 'classic')
    state.players[0].mask = 'tiki'
    state.players[1].mask = 'oni'
    tv.paint(state)
    const mask = portrait(state.players[next].mask)
    expect(tv.art.filter((src) => src.includes('/art/'))).toEqual([mask])
    const phone = stage(true, 2)
    const f = frame(state, state.players[2])
    phone.paint(between(state.arena, f, undefined, 1))
    expect(phone.art.filter((src) => src.includes('/art/'))).toEqual([mask])
    expect(phone.labels).not.toContain('YOU')
    expect(phone.labels).not.toContain(state.players[0].name)
  }
})

it('shows Grounded Queen dash states and hides Warrior wings on knockout', () => {
  const { state } = match(3, 0, 'grounded')
  const queen = state.players[0]
  const tv = stage(true, undefined, 'grounded')
  tv.paint(state)
  expect(tv.labels.filter((label) => label === queen.name)).toHaveLength(1)
  expect(tv.labels).not.toContain('DASH READY')
  queen.dash = 1
  tv.paint(state)
  expect(tv.labels).toContain('DASHING')
  queen.dash = 0
  queen.charges = 0
  queen.cooldown = 1
  tv.paint(state)
  expect(tv.labels).toContain('RECOVERING')

  const worker = state.players[1]
  worker.winged = worker.carrying = true
  for (const self of [undefined, 1]) {
    const screen = stage(true, self)
    const draw = () =>
      screen.paint(
        self === undefined ? state : between(state.arena, frame(state, worker, 'grounded'), undefined, 1),
      )
    worker.out = 0
    draw()
    expect(screen.count('/arrow-blue.png')).toBe(self === undefined ? 0 : 1)
    expect(screen.count('/wings.png')).toBe(1)
    expect(screen.art[screen.art.findIndex((path) => path.endsWith('/wings.png')) + 1]).toMatch(
      /workers.png$/,
    )
    worker.out = 100
    draw()
    expect(screen.count('/arrow-blue.png')).toBe(0)
    expect(screen.count('/wings.png')).toBe(0)
  }
})

it('shows hive progress on TV and readable timers without sprites', () => {
  const { state } = match(3, 0, 'classic')
  const tv = stage()
  state.filled.push(4)
  state.berries.pop()
  tv.paint(state)
  expect(tv.labels).not.toContain('FLIGHT')
  expect(tv.count('/flight.png')).toBe(0)
  expect(tv.labels).not.toContain('DASHING')
  state.players[0].dash = 1
  tv.paint(state)
  expect(tv.labels).toContain('DASHING')
  expect(tv.labels).toContain('HIVE')
  expect(tv.labels).not.toContain('1 / ' + state.goal)
  expect(tv.labels).not.toContain('2 / 2')
  expect(tv.count('/workers.png')).toBe(2)
  expect(tv.count('/berry.png')).toBe(state.berries.length + state.score)
  expect(tv.count('/hole.png')).toBe(state.goal - state.score)
  const fallback = stage(false)
  state.players[1].out = 1
  fallback.paint(state)
  expect(fallback.art).toHaveLength(0)
  expect(fallback.labels).toContain(state.players[1].name + '  1s')
  expect(fallback.labels).toContain(state.players[2].name)
})

it('shows the exact filled hole on TV and phone, even after a skipped frame', () => {
  const { state } = match(3, 0, 'classic')
  const { arena } = state
  state.filled.push(4)
  const f = frame(state, state.players[1])
  const tv = stage(true, undefined, 'classic', false)
  tv.paint(state)
  state.filled.push(2)
  expect(f.filled).toEqual([4])
  const phone = stage(true, 1)
  phone.paint(between(arena, f, undefined, 1))
  const [x, y, w, h] = tv.berries[0]
  const slot = hiveSlots(arena.hive, f.goal)[4]
  expect(x + w / 2).toBeCloseTo((slot.x * 1920) / arena.width)
  expect(y + h / 2).toBeCloseTo((slot.y * 1920) / arena.width)
  expect(phone.berries[0]).toEqual(tv.berries[0])
})

it('interpolates through the horizontal seam without animating a respawn or mutating received frames', () => {
  const { state } = match(4, 0, 'bombs')
  const { arena, players } = state
  players[1].x = arena.width - 0.25
  state.bombs.push({ x: 3, y: 8, vx: 1, vy: 2, fuse: 60 })
  state.blasts.push({ x: 1, y: 5, age: 0 })
  const f = frame(state, players[1], 'bombs')
  state.tick += 3
  players[1].x = 0.75
  state.bombs[0].x = 3.5
  state.blasts[0].age = 3
  const next = frame(state, players[1], 'bombs')
  expect(f.twist).toBe('bombs')
  const mid = between(arena, next, f, 0.5)
  expect(mid.players[1].x).toBeCloseTo(0.25, 2)
  expect(mid.bombs[0].x).toBe(3.25)
  expect(f.bombs[0].x).toBe(3)
  expect(f.blasts[0].age).toBe(0)
  expect(next.players[1].x).toBe(0.75)
  for (const jump of [{ epoch: 2 }, { winner: 'genie' as const }, { tick: 24 }])
    expect(between(arena, { ...next, ...jump }, f, 0.5).players[1].x).toBe(0.75)
  f.players[1].out = 1
  expect(between(arena, next, f, 0.5).players[1].x).toBe(0.75)
})
