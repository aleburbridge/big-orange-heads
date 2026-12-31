import source from './lamp.json'
import type { Facet, Point } from './mask'

// A run of elliptical cross-sections along a path. The long axis follows
// the drawing plane, with independent depth for broad palms and the bowl.
type Section = [x: number, y: number, z: number, radius: number, depth?: number]
function sweep(surface: Facet['surface'], path: Section[], sides = 8): Facet[] {
  const mesh: Facet[] = []
  let previous: Point[] = []
  path.forEach(([x, y, z, r, d = r], i) => {
    const before = path[i - 1] ?? path[i],
      after = path[i + 1] ?? path[i]
    const angle = Math.atan2(after[1] - before[1], after[0] - before[0])
    const ring: Point[] = Array.from({ length: sides }, (_, j) => {
      const a = (j * 2 * Math.PI) / sides
      return [
        x - r * Math.sin(angle) * Math.cos(a),
        y + r * Math.cos(angle) * Math.cos(a),
        z + d * Math.sin(a),
      ]
    })
    if (i)
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        mesh.push({ surface, points: [previous[j], previous[k], ring[k], ring[j]] })
      }
    previous = ring
  })
  return mesh
}

// Mint's Golden Genie Lamp, simplified and reshaped for the smoke anchor.
// See docs/art.md for the source, license and conversion notes.
function lamp(): Facet[] {
  const vertices = source.vertices as Point[]
  const faces: Facet[] = []
  for (let i = 0; i < source.indices.length; i += 3) {
    const points = source.indices.slice(i, i + 3).map((j) => vertices[j])
    faces.push({ surface: 'brass', points })
  }
  return faces
}

function finger(path: Section[]) {
  const [x, y, z, r] = path.at(-1)!
  const [px, py] = path.at(-2)!
  const a = Math.atan2(y - py, x - px)
  return sweep(
    'shell',
    [
      ...path,
      [x + r * 0.68 * Math.cos(a), y + r * 0.68 * Math.sin(a), z, r * 0.72],
      [x + r * Math.cos(a), y + r * Math.sin(a), z, 0],
    ],
    6,
  )
}

function cuff(x: number, y: number, angle: number, r: number) {
  function band(surface: Facet['surface'], profile: [number, number][]) {
    return sweep(
      surface,
      profile.map(([t, s]) => [x + r * t * Math.cos(angle), y + r * t * Math.sin(angle), 0, r * s]),
      10,
    )
  }
  return [
    ...band('gold', [
      [-0.57, 0],
      [-0.55, 1],
      [-0.42, 1.04],
      [-0.34, 0.92],
    ]),
    ...band('gold', [
      [0.34, 0.92],
      [0.42, 1.04],
      [0.55, 1],
      [0.57, 0],
    ]),
    ...band('band', [
      [-0.34, 0.92],
      [0.34, 0.92],
    ]),
    ...sweep('stone', [
      [x, y - r * 0.26, r, 0],
      [x, y, r, r * 0.23],
      [x, y + r * 0.26, r, 0],
    ]),
  ]
}

function point() {
  return [
    ...sweep('shell', [
      [193, 89, 0, 0],
      [220, 89, 0, 57, 41],
      [293, 85, 0, 75, 55],
      [374, 96, 0, 55, 48],
      [458, 95, 0, 46, 37],
    ]),
    ...finger([
      [257, 54, 5, 31],
      [175, 55, 8, 25],
      [96, 64, 7, 19],
      [28, 70, 6, 17],
    ]),
    // Three folded fingers, with the thumb crossing the first knuckle.
    ...[0, 1, 2].flatMap((i) =>
      finger([
        [221 + 42 * i, 89, 1, 25],
        [211 + 44 * i, 131, 18, 24],
        [224 + 43 * i, 151, 31, 19],
        [246 + 40 * i, 136, 44, 16],
      ]),
    ),
    ...finger([
      [347, 84, 25, 33],
      [286, 85, 52, 32],
      [227, 105, 59, 24],
      [184, 119, 51, 18],
    ]),
    ...cuff(454, 95, 0, 79),
  ]
}

function palm() {
  return [
    ...sweep('shell', [
      [45, 183, 0, 36],
      [116, 148, 0, 56, 42],
      [176, 131, 0, 77, 51],
      [235, 112, 0, 61, 32],
      [260, 108, 0, 0],
    ]),
    ...finger([
      [198, 77, 0, 21],
      [265, 55, 7, 18],
      [325, 37, 13, 15],
      [375, 29, 18, 13],
    ]),
    ...finger([
      [216, 103, 4, 21],
      [295, 83, 9, 18],
      [366, 65, 17, 16],
      [431, 58, 29, 13],
    ]),
    ...finger([
      [217, 133, 9, 20],
      [293, 116, 13, 17],
      [368, 102, 20, 15],
      [423, 97, 30, 13],
    ]),
    ...finger([
      [200, 167, 8, 18],
      [275, 150, 14, 16],
      [332, 139, 24, 13],
      [380, 129, 31, 11],
    ]),
    ...finger([
      [111, 147, 17, 35],
      [133, 98, 38, 30],
      [167, 55, 45, 22],
      [217, 23, 44, 16],
    ]),
    ...cuff(62, 181, -0.53, 55),
  ]
}

// A pair of these guards the mask in Punching.
function glove() {
  return [
    ...sweep('shell', [
      [98, 10, 0, 0],
      [98, 22, 0, 53],
      [98, 55, 0, 82],
      [98, 94, 0, 84],
      [98, 134, 0, 67],
      [98, 160, 0, 46],
      [98, 200, 0, 42],
    ]),
    ...finger([
      [138, 138, 28, 28],
      [159, 116, 46, 31],
      [161, 90, 52, 23],
    ]),
    ...cuff(98, 193, Math.PI / 2, 59),
  ]
}

export const props = {
  glove: { width: 200, height: 240, mesh: glove() },
  lamp: { width: 600, height: 340, mesh: lamp() },
  point: { width: 510, height: 190, mesh: point() },
  palm: { width: 460, height: 256, mesh: palm() },
}
