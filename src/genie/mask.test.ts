import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'
import { heartExpressions } from './reactions'
import { masks, type Mask } from './selection'

test('Drama uses its existing comedy and tragedy poses for heart loss', async () => {
  expect(await heartExpressions('drama')).toEqual([drama(0), drama(1)])
})

test('Stephane lowers the mouth corners and angles the eyes inward on impact', async () => {
  const [smile, scowl] = await heartExpressions('bejeweled')
  function lipCornerDrop(mesh: Facet[]) {
    const lips = mesh.filter((f) => f.surface === 'lip').flatMap((f) => f.points)
    const corner = lips.reduce((a, b) => (a[0] > b[0] ? a : b))
    return corner[1] - Math.min(...lips.filter(([x]) => x === 0).map(([, y]) => y))
  }
  expect(lipCornerDrop(smile)).toBeLessThan(0)
  expect(lipCornerDrop(scowl)).toBeGreaterThan(0)
  const eyes = scowl.filter((f) => f.surface === 'eye').flatMap((f) => f.points)
  const inner = eyes.reduce((a, b) => (Math.abs(a[0]) < Math.abs(b[0]) ? a : b))
  const outer = eyes.reduce((a, b) => (Math.abs(a[0]) > Math.abs(b[0]) ? a : b))
  expect(inner[1]).toBeGreaterThan(outer[1])
})

test.each(Object.keys(masks) as Mask[])('%s has distinct heart-loss expressions', async (id) => {
  const [smile, scowl] = await heartExpressions(id)
  expect(scowl).not.toEqual(smile)
  expect(scowl.every((f) => f.points.every((p) => p.every(Number.isFinite)))).toBe(true)
})

test.each([0, 0.5, 1])('Stephane and Drama keep their mouths open through each expression (%s)', (amount) => {
  expect(countRims(mask(amount * 0.99, amount))).toBe(2)
  expect(countRims(drama(amount))).toBe(4)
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
