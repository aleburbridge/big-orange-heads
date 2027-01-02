import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { coast, onIce } from './ice'
import { terrain } from './terrain'
import { scene } from './scene'

it('renders playable ice up to its shoreline and skips downloads without WebGL', async () => {
  const getContext = vi.fn(() => null)
  const canvas = { ownerDocument: { createElement: () => ({ getContext }) } } as unknown as HTMLCanvasElement
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(Error('Unexpected download'))
  try {
    expect(await scene(new AbortController().signal, canvas)).toBeNull()
    expect(getContext).toHaveBeenCalledExactlyOnceWith('webgl2', { antialias: false })
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    fetch.mockRestore()
  }

  const image = new T.Texture()
  const weights = new T.Texture()
  const ice = terrain(image, image, image, image, weights)
  expect(weights.minFilter).toBe(T.LinearFilter)
  expect(weights.generateMipmaps).toBe(false)
  ice.updateMatrixWorld(true)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  let a = coast[coast.length - 1]
  for (const b of coast) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    for (const offset of [-0.02, 0.02]) {
      const k = offset / Math.hypot(dx, dy)
      const x = (a.x + b.x) / 2 - dy * k,
        y = (a.y + b.y) / 2 + dx * k
      ray.ray.origin.set(x, 10, y)
      expect(onIce(x, y)).toBe(offset > 0)
      const top = ray.intersectObject(ice, false)[0]
      if (offset > 0) expect(top.point.y).toBeCloseTo(0)
      else expect(top).toBeUndefined()
    }
    a = b
  }
})
