import { afterEach, expect, it, vi } from 'vitest'
import { drawCat } from './cat'
import { type Course } from './course'
import type { Frame } from './match'
import { draw, drawXp } from './draw'

vi.mock('./art', () => ({
  ready: () => true,
  texture: (name: string) => name,
  orbSheet: () => ({ src: 'orb' }),
  runnerShadow: () => ({ src: 'runner-shadow' }),
}))
vi.mock('./world', () => ({
  drawWorld: () => (lane: number, ahead: number) => ({ x: 240 + lane * 100, y: 635 - ahead * 80, scale: 96 }),
}))
vi.mock('./anvil', () => ({ drawAnvils: () => {} }))
afterEach(() => vi.unstubAllGlobals())

it('uses different cat cells through the tumble and resumes the same tint and pose at a given phase', () => {
  vi.stubGlobal(
    'Image',
    class {
      complete = true
      naturalWidth = 2176
    },
  )
  const createElement = vi.fn(() => {
    const image = { drawImage: vi.fn(), fillRect() {}, globalAlpha: 1 }
    const canvas = { getContext: () => image }
    Object.assign(image, { canvas })
    return canvas
  })
  vi.stubGlobal('document', { createElement })
  function sample(phase: number) {
    const c = { drawImage: vi.fn() }
    drawCat(c as unknown as CanvasRenderingContext2D, 240, 635, 298, 'hurt', phase)
    const layer = c.drawImage.mock.calls[0][0].getContext('2d')
    return { cell: layer.drawImage.mock.calls.at(-1).slice(1, 3), tint: layer.globalAlpha }
  }
  const start = sample(0)
  const middle = sample(0.5)
  const end = sample(1)
  expect(middle.cell).not.toEqual(start.cell)
  expect(end.cell).not.toEqual(middle.cell)
  expect(start.tint).toBeGreaterThan(0)
  expect(end.tint).toBe(0)
  expect(sample(0.5)).toEqual(middle)
  expect(createElement).toHaveBeenCalledTimes(1)
})

it('centers the earned level over the XP bar on host and phone', () => {
  for (const host of [true, false]) {
    const c = { clearRect() {}, drawImage: vi.fn(), fillRect: vi.fn() }
    const ctx = c as unknown as CanvasRenderingContext2D
    drawXp(ctx, 6, host)
    expect(c.fillRect).not.toHaveBeenCalled()
    c.drawImage.mockClear()
    drawXp(ctx, 10, host)
    expect(c.drawImage.mock.calls.map(([name]) => name)).toEqual([
      'experience_bar_background',
      'experience_bar_progress',
    ])
    const [, x, y, width] = c.drawImage.mock.calls[0]
    expect(c.fillRect).toHaveBeenCalled()
    for (const [left, top, w, h] of c.fillRect.mock.calls) {
      expect(Math.abs(left + w / 2 - (x + width / 2))).toBeLessThan(10)
      expect(top + h).toBeLessThanOrEqual(y)
    }
  }
})

function raceCanvas() {
  vi.stubGlobal(
    'Image',
    class {
      complete = true
      naturalWidth = 2880
      width = 2880
      src = ''
    },
  )
  const course = { orbs: [], volleys: [] } as unknown as Course
  const stride = { x: 0, lane: 0, distance: 5, jump: 15, roll: 0 }
  const sprites: [string, number, number][] = []
  const stack: number[] = []
  const ctx = {
    canvas: { width: 480, height: 854 },
    globalAlpha: 1,
    setTransform() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    save() {
      stack.push(this.globalAlpha)
    },
    restore() {
      this.globalAlpha = stack.pop()!
    },
    drawImage(image: HTMLImageElement, sx: number, sy: number) {
      if (image.src) sprites.push([image.src.split('/').pop()!, this.globalAlpha, (sy / 240) * 12 + sx / 240])
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, sprites, stride, course }
}

it('blends nearby rivals once at 30% behind the local cat and clears the layer for each camera', () => {
  const { ctx, course, sprites, stride } = raceCanvas()
  const layer = { ...ctx, drawImage: vi.fn(), clearRect: vi.fn() }
  const canvas = { src: 'ghosts', getContext: () => layer }
  Object.assign(layer, { canvas })
  vi.stubGlobal('document', { createElement: () => canvas })
  const ghost = { ...stride, speed: 6, x: -1, lane: -1, distance: 7, jump: 0, recovering: 0 }
  const frame = {
    ...stride,
    tick: 210,
    xp: 0,
    ghosts: [ghost, { ...ghost }, { ...ghost, distance: 8 }],
  } as Frame
  draw(ctx, course, frame, false, true)
  expect(layer.drawImage).toHaveBeenCalledTimes(2)
  expect(sprites.map(([src, alpha]) => [src, alpha])).toEqual([
    ['ghosts', 0.3],
    ['cat-poses.webp', 1],
  ])
  sprites.length = 0
  draw(ctx, course, { ...frame, ghosts: [ghost] }, false, true)
  expect(layer.clearRect).toHaveBeenCalledTimes(2)
  expect(sprites[0].slice(0, 2)).toEqual(['ghosts', 0.3])
  sprites.length = 0
  draw(ctx, course, { ...frame, distance: 100 }, false, true)
  expect(sprites.map(([src]) => src)).toEqual(['cat-poses.webp'])
})

it('paints a same-lane orb behind the shadow and cat throughout its final approach', () => {
  const { ctx, course, stride, sprites } = raceCanvas()
  course.jumpAt = () => false
  course.orbs = [{ z: 1, lane: 0 }]
  for (const distance of [0, 0.5, 0.95]) {
    sprites.length = 0
    draw(
      ctx,
      course,
      { ...stride, jump: 0, distance, tick: 210, reach: 0.3, collected: [] as number[], xp: 0 } as Frame,
      false,
      true,
    )
    expect(sprites.map(([src]) => src)).toEqual(['orb', 'runner-shadow', 'cat-poses.webp'])
  }
})

it('accelerates nearby orbs toward the runner without pulling across lanes or in reduced motion', () => {
  const { ctx, course, stride } = raceCanvas()
  course.jumpAt = () => false
  course.orbs = [
    { z: 1, lane: 0 },
    { z: 2, lane: 0 },
    { z: 3, lane: 0 },
  ]
  const paint = vi.spyOn(ctx, 'drawImage')
  function sample(ahead: number, x = 0.25, reduced = false, jump = 0) {
    paint.mockClear()
    const frame = {
      ...stride,
      x,
      reach: 0.3,
      jump,
      distance: 3 - ahead,
      collected: [1, 2],
      tick: 210,
      xp: 2,
    } as Frame
    draw(ctx, course, frame, reduced, true)
    const orb = paint.mock.calls.find(([image]) => (image as HTMLImageElement).src === 'orb')!
    const [left, top, size] = orb.slice(5).map(Number)
    return { x: left + size / 2, y: top + size / 2, size }
  }
  const start = sample(2.5),
    next = sample(2),
    close = sample(1),
    last = sample(0.5)
  expect(next.x).toBeGreaterThan(start.x)
  expect(last.x - close.x).toBeGreaterThan(next.x - start.x)
  expect(last.y - close.y).toBeGreaterThan(next.y - start.y)
  expect(last.size).toBeLessThan(close.size)
  expect(sample(0.5, 0.25, false, 24).y).toBeLessThan(last.y)
  expect(sample(0.5, 1).x).toBe(240)
  expect(sample(0.5, 0.25, true).x).toBe(240)
})
