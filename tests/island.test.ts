import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { arenaCamera } from '../src/showdown/island'

it.each([1, 4 / 3, 16 / 9])(
  'keeps the rim in view and targets the projected ground at aspect %d',
  (aspect) => {
    const { camera, frame, target } = arenaCamera()
    for (const radius of [1, 0.75, 0.25, 0.05]) {
      frame(aspect, radius)
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI) / 8
        const x = radius * Math.cos(angle)
        const y = radius * Math.sin(angle)
        const point = new Vector3(x, 0, y).project(camera)
        expect(Math.abs(point.x)).toBeLessThan(1)
        expect(Math.abs(point.y)).toBeLessThan(1)
        const aim = target((point.x + 1) / 2, (1 - point.y) / 2)
        expect(aim?.x).toBeCloseTo(x, 6)
        expect(aim?.y).toBeCloseTo(y, 6)
      }
    }
  },
)
