import { afterEach, expect, it, vi } from 'vitest'
import { drawCat } from './cat'
import { drawXp } from './draw'

vi.mock('./art', () => ({ ready: () => true, texture: (name: string) => name }))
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
