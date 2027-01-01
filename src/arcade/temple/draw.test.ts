import { afterEach, expect, it, vi } from 'vitest'
import { drawCat } from './cat'
import type { Course } from './course'
import type { Frame } from './match'
import { draw, drawXp } from './draw'

vi.mock('./art', () => ({ ready: () => true, texture: (name: string) => name }))
const pack = vi.hoisted(() => ({ canvas: { src: 'pack' }, clearRect: vi.fn(), drawImage: vi.fn() }))
vi.mock('./worldTextures', () => ({ surface: () => pack }))
vi.mock('./world', () => ({ drawWorld: () => () => ({ x: 240, y: 635, scale: 96 }) }))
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

it('shows the 30% human layer only on the Genie phone and the 50% Pikachu trail on all phones', () => {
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
    draw(ctx as unknown as CanvasRenderingContext2D, course, frame, false, small)
    return sprites.splice(0)
  }
  const ghost = ['pikachu.webp', 0.5, 35]
  const solid = ['pikachu.webp', 1, 46]
  expect(render(true, false)).toEqual([['pack', 0.3, expect.any(Number)], ghost, solid])
  expect(pack.drawImage).toHaveBeenCalledTimes(7)
  expect(render(true, true)).toEqual([solid])
  expect(render(false, false)).toEqual([ghost, ['cat-poses.webp', 1, expect.any(Number)]])
  expect(render(false, true)).toEqual([['cat-poses.webp', 1, expect.any(Number)]])
  expect(pack.clearRect).toHaveBeenCalledTimes(1)
})
