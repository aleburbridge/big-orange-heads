import type { Mask } from './selection'
import { facets, type Facet } from './mask'
import count from './pieces/count.json'
import lamp from './pieces/lamp.json'
import palm from './pieces/palm.json'
import pinch from './pieces/pinch.json'
import point from './pieces/point.json'

import hands from './pieces/hands.json'

type Pose = keyof typeof hands.poses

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
  flinch: hand('flinch'),
  count: { width: 320, height: 450, mesh: facets(count) },
  lamp: { width: 600, height: 340, mesh: facets(lamp) },
  pinch: { width: 420, height: 420, mesh: facets(pinch) },
  point: { width: 510, height: 190, mesh: facets(point) },
  grip: { width: 460, height: 256, mesh: facets(palm, [palm.grip, 1]) },
  palm: { width: 460, height: 256, mesh: facets(palm) },
}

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

function colorHand(mesh: Facet[], id: Mask): Facet[] {
  const color = id === 'bejeweled' ? 'opal' : colors[id]
  const cuff = typeof color === 'number' ? (color & 0xfefefe) >> 1 : 'shadow'
  return mesh.map(({ points, surface, shade }) => ({
    shade,
    trim: shade !== undefined && (surface === 'band' || surface === 'stone') ? surface : undefined,
    points,
    surface: surface === 'shell' ? color : surface === 'band' ? cuff : surface,
  }))
}

// Full Blender poses keep the thumb and knuckles in contact. Pose zero is the fist.
const countPoses = [count.fist, count.one, count.two, count.three, count.four]
export function countingHand(id: Mask, remaining: number) {
  const pose = countPoses[remaining]
  return pose ? colorHand(facets(count, [pose, 1]), id) : handMesh('count', id)
}
