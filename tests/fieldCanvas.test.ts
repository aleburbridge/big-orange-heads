import { afterEach, expect, it, vi } from 'vitest'
import { fitField, watchField } from '../src/arcade/fieldCanvas'

afterEach(() => vi.unstubAllGlobals())

function layer(density = 1) {
  const setTransform = vi.fn()
  const canvas = {
    ownerDocument: { defaultView: { devicePixelRatio: density } },
    getContext: () => ({ setTransform }),
  } as unknown as HTMLCanvasElement
  return { canvas, setTransform }
}

it('fits the visible 16:9 image in either orientation and caps it at the native resolution', () => {
  const { canvas, setTransform } = layer(2)
  fitField(canvas, 1920, { width: 384, height: 844 })
  expect([canvas.width, canvas.height]).toEqual([768, 432])
  expect(setTransform).toHaveBeenCalledWith(0.4, 0, 0, 0.4, 0, 0)
  fitField(canvas, 1920, { width: 844, height: 384 })
  expect([canvas.width, canvas.height]).toEqual([1376, 774])
  fitField(canvas, 1920, { width: 3840, height: 2160 })
  expect([canvas.width, canvas.height]).toEqual([1920, 1080])
  expect(setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0)
})

it('redraws all layers once on resize and preserves the paused picture while hidden', () => {
  let resize: (entries: { contentRect: { width: number; height: number } }[]) => void
  const disconnect = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: typeof resize) {
        resize = callback
      }
      observe() {}
      disconnect = disconnect
    },
  )
  const layers = [layer().canvas, layer().canvas]
  const redraw = vi.fn()
  const stop = watchField(layers, 1600, redraw)
  for (const width of [320, 330, 0]) resize!([{ contentRect: { width, height: 400 } }])
  expect(redraw).toHaveBeenCalledTimes(1)
  for (const canvas of layers) expect([canvas.width, canvas.height]).toEqual([640, 360])
  stop()
  expect(disconnect).toHaveBeenCalledOnce()
})
