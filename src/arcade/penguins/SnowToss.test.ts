import { expect, test } from 'vitest'
import palm from '../../genie/pieces/palm.json'

// Follow each finger from its knuckle through the centres of the mesh rings.
function lengths(vertices: number[][], axes = [0, 1, 2]) {
  const ring = (start: number, count = 4) => Array.from({ length: count }, (_, i) => start + i)
  const digits = Array.from({ length: 4 }, (_, i) => {
    const base = 33 + 14 * i
    return [ring(20 + 3 * i), ring(base), ring(base + 4), ring(base + 8), ring(base + 12, 2)]
  })
  digits.push([
    [3, 89, 92, 10],
    [91, 90, 93, 94],
    [96, 95, 97, 98],
    [99, 100],
  ])
  return digits.flatMap((digit) => {
    const joints = digit.map((ids) =>
      axes.map((axis) => ids.reduce((sum, id) => sum + vertices[id][axis], 0) / ids.length),
    )
    return joints.slice(1).map((joint, i) => Math.hypot(...joint.map((n, axis) => n - joints[i][axis])))
  })
}

test('each snow pose keeps the default finger lengths', () => {
  for (const pose of ['snowCup', 'snowCurl', 'snowRelease'] as const) {
    const rest = lengths(palm.vertices)
    const posed = palm.vertices.slice()
    for (const [id, ...delta] of palm[pose]) posed[id] = palm.vertices[id].map((v, i) => v + delta[i])
    // The Blender exporter rounds each coordinate to two decimal places.
    lengths(posed).forEach((n, i) => expect(Math.abs(n - rest[i])).toBeLessThan(0.02))
    if (pose === 'snowRelease') {
      // A rigid turn preserves every distance, including the knuckles' positions
      // relative to the cuff. Matching bone lengths alone would miss a stretched palm.
      const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, axis) => v - b[axis]))
      let error = 0
      for (let i = 0; i < posed.length; i++) {
        for (let j = 0; j < i; j++) {
          const change = distance(posed[i], posed[j]) - distance(palm.vertices[i], palm.vertices[j])
          error = Math.max(error, Math.abs(change))
        }
      }
      expect(error).toBeLessThan(0.03)

      // Keep the four open fingers foreshortened in the sticker's side view.
      const projected = lengths(posed, [0, 1])
      const sum = (segments: number[], start: number) =>
        segments.slice(start, start + 4).reduce((a, b) => a + b)
      for (const i of [0, 4, 8, 12]) expect(sum(projected, i)).toBeLessThan(0.9 * sum(rest, i))
    }
  }
})
