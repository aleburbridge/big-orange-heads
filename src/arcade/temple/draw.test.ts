import { afterEach, expect, it, vi } from 'vitest'
import { drawCat } from './cat'
import type { Course } from './course'
import type { Frame } from './match'
import { draw, drawXp } from './draw'

vi.mock('./art', () => ({
  ready: () => true,
  texture: (name: string) => name,
  orbSheet: () => ({ src: 'orb' }),
}))
const pack = vi.hoisted(() => ({ canvas: { src: 'pack' }, clearRect: vi.fn(), drawImage: vi.fn() }))
vi.mock('./worldTextures', () => ({ surface: () => pack }))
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
  vi.stubGlobal('document', {
    createElement: () => {
      const image = { drawImage: vi.fn(), fillRect() {}, globalAlpha: 1 }
      return { getContext: () => image }
    },
  })
  function sample(phase: number) {
    const c = { drawImage: vi.fn() }
    drawCat(c as unknown as CanvasRenderingContext2D, 240, 635, 298, 'hurt', phase)
    const layer = c.drawImage.mock.calls[0][0].getContext('2d')
    return { cell: layer.drawImage.mock.calls[0].slice(1, 3), tint: layer.globalAlpha }
  }
  const start = sample(0)
  const middle = sample(0.5)
  const end = sample(1)
  expect(middle.cell).not.toEqual(start.cell)
  expect(end.cell).not.toEqual(middle.cell)
  expect(start.tint).toBeGreaterThan(0)
  expect(end.tint).toBe(0)
  expect(sample(0.5)).toEqual(middle)
})

it.each([true, false])('centers the earned level over the XP bar (host %s)', (host) => {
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
})

function raceCanvas() {
  vi.stubGlobal(
    'Image',
    class {
      complete = true
      naturalWidth = 2880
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
    scale() {},
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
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

it('shows only the opposing side on phones and no overlays on host panels', () => {
  const { ctx, sprites, stride, course } = raceCanvas()
  function render(genie: boolean, small: boolean) {
    const frame = {
      ...stride,
      genie,
      humans: Array(7).fill(stride),
      tick: 210,
      xp: 0,
      trail: stride,
      jump: 0,
      roll: 21,
    } as Frame
    draw(ctx, course, frame, false, small)
    return sprites.splice(0)
  }
  const ghost = ['pikachu.webp', 0.6, 35]
  const solid = ['pikachu.webp', 1, 46]
  expect(render(true, false)).toEqual([['pack', 0.6, expect.any(Number)], solid])
  expect(pack.drawImage).toHaveBeenCalledTimes(7)
  expect(render(true, true)).toEqual([solid])
  expect(render(false, false)).toEqual([ghost, ['cat-poses.webp', 1, expect.any(Number)]])
  expect(render(false, true)).toEqual([['cat-poses.webp', 1, expect.any(Number)]])
  expect(pack.clearRect).toHaveBeenCalledTimes(1)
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
