import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { arenaCamera } from '../src/showdown/island'
import { flightSeconds } from '../src/showdown/arena'

it.each([1, 4 / 3, 16 / 9])('throws from below the frame to the marked spot at aspect %d', (aspect) => {
  const { camera, frame, placeMetal } = arenaCamera()
  for (const radius of [1, 0.5, 0.1]) {
    frame(aspect, radius)
    for (const y of [-radius, 0, radius]) {
      const x = y === 0 ? radius : 0
      const r = 0.136
      const at = (t: number) => placeMetal(new Vector3(), { x, y, r, age: t * flightSeconds })
      expect(at(0).project(camera).y).toBeLessThan(-1)
      expect(at(0.5).y).toBeGreaterThan(at(0).y)
      expect(at(0.5).z).toBeGreaterThan(y)
      expect(Math.abs(at(0.5).project(camera).y)).toBeLessThan(1)
      expect(at(1)).toEqual(new Vector3(x, r, y))
      expect(at(2)).toEqual(at(1))
    }
  }
})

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
