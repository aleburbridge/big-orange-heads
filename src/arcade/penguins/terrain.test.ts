import { expect, it } from 'vitest'
import * as T from 'three'
import { coast, onIce } from './ice'
import { terrain } from './terrain'

it('places the visible top exactly on the playable side of each shoreline segment', () => {
  const image = new T.Texture()
  const ice = terrain(image, image, image, image)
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
