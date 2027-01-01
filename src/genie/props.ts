import type { Mask } from './selection'
import { facets, type Facet } from './mask'
import count from './pieces/count.json'
import lamp from './pieces/lamp.json'
import palm from './pieces/palm.json'
import pinch from './pieces/pinch.json'
import point from './pieces/point.json'

// Each Blender frame rotates the original finger bones without stretching them.
export const spellFrames = palm.spell.frames.map((digits) => {
  const vertices = [...palm.spell.base, ...digits, ...palm.spell.cuff]
  return { vertices, mesh: facets({ vertices, faces: palm.faces }) }
})

export const props = {
  count: { width: 320, height: 450, mesh: facets(count) },
  lamp: { width: 600, height: 340, mesh: facets(lamp) },
  pinch: { width: 420, height: 420, mesh: facets(pinch) },
  point: { width: 510, height: 190, mesh: facets(point) },
  spell: { width: 460, height: 280, mesh: spellFrames[0].mesh },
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
const hands = new Map<string, ReturnType<typeof facets>>()
export function handMesh(part: Hand, id: Mask) {
  const key = part + id
  let mesh = hands.get(key)
  if (!mesh) {
    mesh = colorHand(props[part].mesh, id)
    hands.set(key, mesh)
  }
  return mesh
}

export function castingHand(id: Mask, frame: 0 | 1) {
  const { vertices, mesh } = spellFrames[frame]
  // The end of each digit is a single edge on the palm mesh.
  // Fan out across the portrait in the order the fingertips appear on screen.
  const tips = [99, 87, 73, 45, 59].map((i) => ({
    x: (vertices[i][0] + vertices[i + 1][0]) / 2,
    y: (vertices[i][1] + vertices[i + 1][1]) / 2,
  }))
  return { tips, panels: colorHand(mesh, id) }
}

function colorHand(mesh: Facet[], id: Mask): Facet[] {
  const color = id === 'bejeweled' ? 'opal' : colors[id]
  const cuff = typeof color === 'number' ? (color & 0xfefefe) >> 1 : 'shadow'
  return mesh.map(({ points, surface }) => ({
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
