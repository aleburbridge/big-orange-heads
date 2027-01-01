import type { Mask } from './selection'
import { facets, type Facet } from './mask'
import lamp from './pieces/lamp.json'
import hands from './pieces/hands.json'

type Pose = keyof typeof hands.poses
type Digit = keyof typeof hands.digits

// Flipping the Y axis for the canvas reverses Blender's winding. Mirrored
// views flip it back. Keep the cuff seam first and the stone apex first.
const reversed = hands.faces.map(([first, ...rest]) => {
  const surface = rest.pop()!
  const indices = surface === 'band' ? [rest[0], first, rest[2], rest[1]] : [first, ...rest.reverse()]
  return [...indices, surface]
})
function hand(pose: Pose, width = 460, height = 256) {
  const { vertices, mirror, shade } = hands.poses[pose]
  const mesh = facets({ vertices, faces: mirror ? hands.faces : reversed })
  shade.forEach((value, i) => {
    mesh[i].shade = value
  })
  return { width, height, mesh }
}
export const props = {
  lamp: { width: 600, height: 340, mesh: facets(lamp) },
  point: hand('point', 510, 252),
  palm: hand('palm'),
  grip: hand('grip'),
  flinch: hand('flinch'),
  slam: hand('slam'),
  pinch: hand('pinch', 420, 420),
  brim: hand('brim', 420, 420),
  spell: hand('spell', 460, 280),
  cast: hand('cast', 460, 280),
  snowCup: hand('snowCup'),
  snowCurl: hand('snowCurl'),
  snowRelease: hand('snowRelease'),
  count: hand('count5', 320, 450),
}
const counts = (['count0', 'count1', 'count2', 'count3', 'count4'] as const).map((pose) =>
  hand(pose, 320, 450),
)
// Use the dominant lacquer on each mask. Preserve the gold trim and cuff stones.
const colors = {
  tiki: 0xad5828,
  drama: 0xebc8dc,
  oni: 0xd22215,
  plague: 0x532446,
  cat: 0x909cb1,
  majora: 0x592790,
  bat: 0x263043,
}
type Hand = Exclude<keyof typeof props, 'lamp'>
const colored = new Map<string, ReturnType<typeof facets>>()
export function handMesh(part: Hand, id: Mask) {
  const key = part + id
  let mesh = colored.get(key)
  if (!mesh) {
    mesh = colorHand(props[part].mesh, id)
    colored.set(key, mesh)
  }
  return mesh
}

export function countingHand(id: Mask, remaining: number) {
  return colorHand((counts[remaining] ?? props.count).mesh, id)
}

function colorHand(mesh: Facet[], id: Mask): Facet[] {
  const color = id === 'bejeweled' ? 'opal' : colors[id]
  const cuff = typeof color === 'number' ? (color & 0xfefefe) >> 1 : 'shadow'
  return mesh.map(({ points, surface, shade }) => ({
    points,
    shade,
    surface: surface === 'shell' ? color : surface === 'band' ? cuff : surface,
    trim: surface === 'band' || surface === 'stone' ? surface : undefined,
  }))
}

export function fingers(part: Hand, id: Mask, ...digits: Digit[]) {
  const mesh = handMesh(part, id)
  return digits.flatMap((digit) => hands.layers[digit].map((i) => mesh[i]))
}
export function fingertip(pose: Pose, digit: Digit) {
  const { vertices } = hands.poses[pose]
  const tip = hands.digits[digit]
  const center = (axis: number) => tip.reduce((sum, i) => sum + vertices[i][axis], 0) / tip.length
  return { x: center(0), y: center(1) }
}
export function castingHand(id: Mask, frame: 0 | 1) {
  const part = frame === 0 ? 'spell' : 'cast'
  const tips = (Object.keys(hands.digits) as Digit[]).map((digit) => fingertip(part, digit))
  return { tips: tips.sort((a, b) => a.x - b.x), panels: handMesh(part, id) }
}
