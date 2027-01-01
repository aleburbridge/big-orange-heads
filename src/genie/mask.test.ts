import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'

test('Stephane and Drama keep their mouths open through each expression', () => {
  for (const amount of [0, 0.5, 1]) {
    expect(countRims(mask(amount * 0.99, amount))).toBe(2)
    expect(countRims(drama(amount))).toBe(4)
  }
})

function countRims(mesh: Facet[]) {
  // Interior edges must have a neighbour running in the opposite direction.
  const edges = new Map<string, [string, string]>()
  for (const { points } of mesh) {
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
  let loops = 0
  while (rim.size) {
    const start = rim.keys().next().value!
    let point = start
    do {
      const next = rim.get(point)
      expect(next).toBeDefined()
      rim.delete(point)
      point = next!
    } while (point !== start)
    loops++
  }
  return loops
}
