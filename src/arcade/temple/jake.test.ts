import { afterEach, expect, it, vi } from 'vitest'
import { loadArt, ready } from './art'
import { drawJake, loadJake } from './jake'

afterEach(() => vi.unstubAllGlobals())

it('draws the same Jake pose during a delayed or failed download and after retrying', () => {
  let full: HTMLImageElement
  vi.stubGlobal(
    'Image',
    class {
      width = 864
      naturalWidth = 0
      complete = false
      onload?: () => void
      set src(url: string) {
        if (url.endsWith('/temple/jake.webp')) full = this as unknown as HTMLImageElement
        else this.onload?.()
      }
    },
  )
  const canvas = { drawImage: vi.fn() }
  const render = () => {
    drawJake(canvas as unknown as CanvasRenderingContext2D, 240, 635, 149, 'enter', 0)
    return canvas.drawImage.mock.lastCall!
  }
  loadArt()
  loadJake()
  expect(ready()).toBe(true)
  const compact = render()
  expect(compact.slice(1, 5)).toEqual([720, 360, 72, 72])
  Object.assign(full!, { complete: true })
  expect(render()).toEqual(compact)
  const failed = full!
  loadJake()
  expect(full!).not.toBe(failed)
  Object.assign(full!, { complete: true, width: 2880, naturalWidth: 2880 })
  const loaded = render()
  expect(loaded.slice(1, 5)).toEqual([2400, 1200, 240, 240])
  expect(loaded.slice(5)).toEqual(compact.slice(5))
})
