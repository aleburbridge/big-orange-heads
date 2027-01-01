import { afterEach, expect, it, vi } from 'vitest'
import { drawCat } from './cat'
import { finish, type Course } from './course'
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
    createRadialGradient: () => ({ addColorStop() {} }),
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
  const ghost = ['jake.webp', 0.6, 25]
  const solid = ['jake.webp', 1, 36]
  expect(render(true, false)).toEqual([['pack', 0.6, expect.any(Number)], solid])
  expect(pack.drawImage).toHaveBeenCalledTimes(7)
  expect(render(true, true)).toEqual([solid])
  expect(render(false, false)).toEqual([['cat-poses.webp', 1, expect.any(Number)], ghost])
  expect(render(false, true)).toEqual([['cat-poses.webp', 1, expect.any(Number)]])
  expect(pack.clearRect).toHaveBeenCalledTimes(1)
})

it('keeps Jake and the trail at half size with the same foot anchor on both screens', () => {
  const { ctx, course, stride } = raceCanvas()
  const paint = vi.spyOn(ctx, 'drawImage')
  const running = { ...stride, jump: 0 }
  for (const [genie, small] of [
    [true, true],
    [true, false],
    [false, false],
  ]) {
    paint.mockClear()
    const frame = { ...running, genie, tick: 180, xp: 0, trail: running } as Frame
    draw(ctx, course, frame, false, small)
    const jake = paint.mock.calls.filter(([image]) => (image as HTMLImageElement).src?.endsWith('jake.webp'))
    expect(jake).toHaveLength(1)
    const [left, top, width, height] = jake[0].slice(5).map(Number)
    expect(width).toBeCloseTo(149 * 1.24)
    expect(height).toBe(width)
    expect(left + width / 2).toBeCloseTo(240)
    expect(top + height * 0.875).toBeCloseTo(635)
  }
})

it('keeps a trailing Jake below the hotbar in his lane when the cat gets ahead', () => {
  const { ctx, course, stride } = raceCanvas()
  const paint = vi.spyOn(ctx, 'drawImage')
  const trail = { ...stride, x: 1, lane: 1, jump: 0 }
  const frame = { ...stride, distance: 30, genie: false, tick: 400, xp: 0, trail } as Frame
  draw(ctx, course, frame, false, false)
  const jake = paint.mock.calls.find(([image]) => (image as HTMLImageElement).src?.endsWith('jake.webp'))!
  const [left, top, width, height] = jake.slice(5).map(Number)
  expect(left + width / 2).toBeCloseTo(348)
  expect(top).toBeGreaterThan(754)
  expect(top + height).toBeLessThan(854)
})

it('hands the salmon to Jake on the first catch pose and holds still with reduced motion', () => {
  const { ctx, course, stride, sprites } = raceCanvas()
  const paint = vi.spyOn(ctx, 'drawImage')
  function sample(ending: number, reduced = false) {
    paint.mockClear()
    const frame = {
      ...stride,
      distance: finish,
      tick: 2800,
      genie: true,
      xp: 5,
      won: true,
      winner: 'genie',
      ending,
    } as Frame
    draw(ctx, course, frame, reduced, true)
    const pedestal = paint.mock.calls.some(([image]) => String(image) === 'salmon')
    return { pedestal, pose: sprites.pop()![2] }
  }
  expect(sample(11)).toEqual({ pedestal: true, pose: 108 })
  expect(sample(12)).toEqual({ pedestal: false, pose: 109 })
  expect(sample(12, true).pose).toBe(sample(112, true).pose)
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
