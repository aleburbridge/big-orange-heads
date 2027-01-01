import type { Mask } from './selection'
import { facets } from './mask'
import glove from './pieces/glove.json'
import lamp from './pieces/lamp.json'
import palm from './pieces/palm.json'
import pinch from './pieces/pinch.json'
import point from './pieces/point.json'

export const props = {
  glove: { width: 200, height: 240, mesh: facets(glove) },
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
  cat: 0xef82ac,
  majora: 0x592790,
  bat: 0x263043,
}
type Hand = Exclude<keyof typeof props, 'lamp'>
const hands = new Map<string, ReturnType<typeof facets>>()
export function handMesh(part: Hand, id: Mask) {
  const key = part + id
  let mesh = hands.get(key)
  if (!mesh) {
    const color = id === 'bejeweled' ? 'opal' : colors[id]
    const cuff = typeof color === 'number' ? (color & 0xfefefe) >> 1 : 'shadow'
    mesh = props[part].mesh.map(({ points, surface }) => ({
      points,
      surface: surface === 'shell' ? color : surface === 'band' ? cuff : surface,
    }))
    hands.set(key, mesh)
  }
  return mesh
}
