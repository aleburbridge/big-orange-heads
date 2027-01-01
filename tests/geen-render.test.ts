import { afterEach, expect, it, vi } from 'vitest'
import { display } from '../src/arcade/geen/render'
import { portrait } from '../src/genie/selection'
import { match } from './geen-play'

afterEach(() => vi.unstubAllGlobals())

function stage(loaded = true) {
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
  const ctx = {
    drawImage(img: HTMLImageElement) {
      art.push(img.src)
    },
    fillText(name: string) {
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
  const displayView = display({ getContext: () => ctx } as unknown as HTMLCanvasElement)
  return {
    paint(field: Parameters<typeof displayView.draw>[0]) {
      art.length = labels.length = 0
      displayView.draw(field)
    },
    count: (suffix: string) => art.filter((src) => src.endsWith(suffix)).length,
    art,
    labels,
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
    expect(tv.art.filter((src) => src.includes('/art/'))).toEqual([portrait(state.players[next].mask)])
  }
})

it('keeps names, scores and respawn timers readable without any loaded sprites', () => {
  const { state } = match(3, 0, 'classic')
  const tv = stage(false)
  state.players[1].out = 1
  tv.paint(state)
  expect(tv.art).toHaveLength(0)
  expect(tv.labels).toContain('0 / ' + state.goal)
  expect(tv.labels).toContain('1 / 2')
  expect(tv.labels).toContain(state.players[1].name + '  1s')
  expect(tv.labels).toContain(state.players[2].name)
})
