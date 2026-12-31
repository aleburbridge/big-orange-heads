import { expect, test } from 'vitest'
import { mask } from './mask'

test.each([0, 0.5, 1])('the mask has a single open rim as the face moves (%s)', (amount) => {
  // Interior edges must have a neighbour running in the opposite direction.
  const edges = new Map<string, [string, string]>()
  for (const { points } of mask(amount * 0.99, amount)) {
    points.forEach((vertex, i) => {
      const a = vertex.join()
      const b = points[(i + 1) % points.length].join()
      expect(edges.has(a + '/' + b)).toBe(false)
      edges.set(a + '/' + b, [a, b])
    })
  }
  const rim = new Map<string, string>()
  for (const [a, b] of edges.values()) {
    if (!edges.has(b + '/' + a)) {
      expect(rim.has(a)).toBe(false)
      rim.set(a, b)
    }
  }
  const start = rim.keys().next().value!
  let point = start
  do {
    const next = rim.get(point)
    expect(next).toBeDefined()
    rim.delete(point)
    point = next!
  } while (point !== start)
  expect(rim.size).toBe(0)
})
