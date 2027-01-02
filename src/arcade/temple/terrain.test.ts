import { afterEach, expect, it, vi } from 'vitest'
import { terrain } from './terrain'

afterEach(() => vi.unstubAllGlobals())

it('clips projected stonework without wrapping into adjacent rows and clears between banks', () => {
  vi.stubGlobal(
    'ImageData',
    class {
      data: Uint8ClampedArray
      constructor(w: number, h: number) {
        this.data = new Uint8ClampedArray(w * h * 4)
      }
    },
  )
  const raster = terrain(4, 3)
  const tile = { width: 4, height: 2, data: Uint32Array.of(1, 2, 3, 4, 5, 6, 7, 8) }
  raster.column(tile, 1, 2, -1, 2)
  raster.rect(tile, 2, 0, 4, 1, 0, 1, 4, 1)
  raster.span(tile, 0, 1, 1, -1, 2, 4)
  expect([...raster.data]).toEqual([0, 0, 6, 6, 3, 4, 0, 0, 6, 7, 8, 0])
  raster.clear(true)
  expect(raster.data.every((color) => color === 0)).toBe(true)
  raster.clear()
  expect([...raster.image.data.slice(0, 4)]).toEqual([129, 72, 46, 255])
  const lava = { width: 1, height: 1, data: Uint32Array.of(0xff0020ff) }
  raster.span(lava, 0, 0, 1, 0, 0, 1, 128)
  expect([...raster.image.data.slice(0, 4)]).toEqual([192, 52, 23, 255])
})
