import face from './pieces/bejeweled.json'

export type Point = [number, number, number]
type Surface =
  | number
  | 'porcelain'
  | 'shell'
  | 'opal'
  | 'jewel'
  | 'socket'
  | 'eye'
  | 'shadow'
  | 'lip'
  | 'rim'
  | 'stone'
  | 'brass'
  | 'gold'
  | 'band'
export type Facet = { points: Point[]; surface: Surface; trim?: 'band' | 'stone'; shade?: number }

// Blender exports vertices in canvas coordinates, with Z towards the viewer.
// Each shape key contains only the displacements from the resting pose.
type Mesh = { vertices: number[][]; faces: (number | string)[][] }
type Shape = [offsets: number[][], weight: number]

export function facets(mesh: Mesh, ...shapes: Shape[]): Facet[] {
  const points = mesh.vertices.map(([x, y, z]): Point => [x, y, z])
  for (const [offsets, weight] of shapes) {
    for (const [i, dx, dy, dz] of offsets) {
      const p = points[i]
      p[0] += weight * dx
      p[1] += weight * dy
      p[2] += weight * dz
    }
  }
  return mesh.faces.map((face) => {
    const surface = face.at(-1) as Surface
    return { points: face.slice(0, -1).map((i) => points[i as number]), surface }
  })
}

export function mask(blink: number, smile: number) {
  return facets(face, [face.blink, blink], [face.smile, smile])
}
