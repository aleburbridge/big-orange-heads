import { afterEach, expect, it, vi } from 'vitest'
import { frame } from '../src/arcade/geen/frame'
import { between } from '../src/arcade/geen/monitor'
import { display, type Scene } from '../src/arcade/geen/render'
import { portrait } from '../src/genie/selection'
import { match } from './geen-play'

afterEach(() => vi.unstubAllGlobals())

function stage(loaded = true, self?: number, twist = 'classic') {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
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
  const positions = new Map<string, { x: number; y: number }>()
  const ctx = {
    drawImage(img: HTMLImageElement, x: number, y: number) {
      positions.set(img.src.split('/').at(-1)!, { x, y })
      art.push(img.src)
    },
    fillText(name: string, x: number, y: number) {
      positions.set(name, { x, y })
      labels.push(name)
    },
    measureText(name: string) {
      return { width: name.length * 16 }
    },
    strokeText() {},
    fillRect() {},
    translate() {},
    rotate() {},
    scale() {},
    save() {},
    restore() {},
  }
  const displayView = display({ getContext: () => ctx } as unknown as HTMLCanvasElement, twist, self)
  return {
    paint(field: Scene) {
      positions.clear()
      art.length = labels.length = 0
      displayView.draw(field)
    },
    count: (suffix: string) => art.filter((src) => src.endsWith(suffix)).length,
    art,
    labels,
    positions,
  }
}

it('wraps player and berry art at both edges without duplicating names or changing the field', () => {
  const { state } = match(3, 0, 'classic')
  const tv = stage()
  tv.paint(state)
  const workers = tv.count('/workers.png'),
    berries = tv.count('/berry.png')
  const p = state.players[1]
  for (const x of [0.05, state.arena.width - 0.05]) {
    p.x = state.berries[0].x = x
    const before = structuredClone(state)
    tv.paint(state)
    expect(tv.count('/workers.png')).toBe(workers + 1)
    expect(tv.count('/berry.png')).toBe(berries + 1)
    expect(tv.labels.filter((name) => name === p.name)).toHaveLength(1)
    expect(state).toEqual(before)
  }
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

it('marks only the local character once on phones, even at the seam, and hides it during knockouts', () => {
  const { state } = match(4, 1, 'classic')
  const arrows = (self?: number) => {
    const view = stage(true, self)
    view.paint(state)
    return [view.count('/arrow-blue.png'), view.count('/arrow-gold.png')]
  }
  state.players[0].x = 0.02
  state.players[1].x = state.arena.width - 0.02
  expect(arrows()).toEqual([0, 0])
  expect(arrows(0)).toEqual([1, 0])
  expect(arrows(1)).toEqual([0, 1])
  state.players[0].out = 2
  expect(arrows(0)).toEqual([0, 0])
  state.players[0].out = 0
  expect(arrows(0)).toEqual([1, 0])
})

it('keeps the phone arena fixed as the triangle moves and leaves the TV hive label clear', () => {
  const { state } = match(4, 0, 'grounded')
  const tv = stage()
  tv.paint(state)
  const { hive, width } = state.arena
  const u = 1920 / width
  const y = tv.positions.get(state.players[0].name)!.y
  expect(y < hive.y * u - 16 || y > (hive.y + hive.h) * u + 16).toBe(true)
  const phone = stage(true, 1)
  const worker = state.players[1]
  for (const x of [1, 6, width - 1]) {
    worker.x = x
    phone.paint(state)
    expect(phone.positions.get('keep.png')).toEqual({ x: 0, y: 0 })
    expect(phone.positions.get('hive.png')!.x).toBeCloseTo(hive.x * u)
    const marker = phone.positions.get('arrow-blue.png')!
    expect(Math.abs(marker.x + 26.5 - x * u)).toBeLessThanOrEqual(0.5)
    expect(marker.y + 46).toBeLessThan(worker.y * u)
  }
})

it('shows the Grounded Queen’s name once on the field and only reports active dash states', () => {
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
  queen.cooldown = 1
  tv.paint(state)
  expect(tv.labels).toContain('RECOVERING')
})

it('shows berry progress in the hive without extra Worker or berry counters on TV', () => {
  const { state } = match(3, 0, 'classic')
  const tv = stage()
  state.score = 1
  state.berries.pop()
  tv.paint(state)
  expect(tv.labels).toContain('FLIGHT')
  expect(tv.labels).toContain('HIVE')
  expect(tv.labels).not.toContain('1 / ' + state.goal)
  expect(tv.labels).not.toContain('2 / 2')
  expect(tv.count('/workers.png')).toBe(2)
  expect(tv.count('/berry.png')).toBe(state.berries.length + state.score)
})

it('keeps names and respawn timers readable without any loaded sprites', () => {
  const { state } = match(3, 0, 'classic')
  const tv = stage(false)
  state.players[1].out = 1
  tv.paint(state)
  expect(tv.art).toHaveLength(0)
  expect(tv.labels).toContain(state.players[1].name + '  1s')
  expect(tv.labels).toContain(state.players[2].name)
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

it('draws Warrior wings behind the carrier on both screens and hides them on knockout', () => {
  const { state } = match(3, 0, 'grounded')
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
    expect(screen.count('/wings.png')).toBe(1)
    expect(screen.art[screen.art.findIndex((path) => path.endsWith('/wings.png')) + 1]).toMatch(
      /workers.png$/,
    )
    worker.out = 100
    draw()
    expect(screen.count('/wings.png')).toBe(0)
  }
})
