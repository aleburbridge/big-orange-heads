// Blender exports two triangles per quad and groups them by material.
// Restore the course renderer's clockwise corners and 16-pixel UV bounds.
const directions = {
  '1,0,0': 'east',
  '-1,0,0': 'west',
  '0,1,0': 'up',
  '0,-1,0': 'down',
  '0,0,1': 'south',
  '0,0,-1': 'north',
}

export function blockGeometry({ doc, accessor }) {
  const vertices = []
  const faces = []
  const indices = new Map()
  for (const { attributes, material } of doc.meshes[0].primitives) {
    const positions = accessor(attributes.POSITION)
    const normals = accessor(attributes.NORMAL)
    const uv = accessor(attributes.TEXCOORD_0)
    const corners = accessor(attributes._CORNER)
    for (const [i, corner] of corners.entries()) {
      const [x, y, z] = positions[i]
      const key = positions[i].join(',')
      if (!indices.has(key)) {
        indices.set(key, vertices.length)
        vertices.push({ x, y, z })
      }
      const dir = directions[normals[i].join(',')]
      if (!dir) throw Error('Expected an axis-aligned block face')
      const face = (faces[Math.floor(corner / 4)] ??= {
        dir,
        name: doc.materials[material].name,
        indices: [],
      })
      const slot = corner % 4
      if (face.indices[slot] !== undefined) throw Error('Repeated block corner ' + corner)
      face.indices[slot] = indices.get(key)
      if (slot === 0) [face.u, face.v] = uv[i].map((n) => n * 16)
      if (slot === 2) [face.r, face.b] = uv[i].map((n) => n * 16)
    }
  }
  for (const face of faces) {
    if (!face || face.indices.filter(Number.isInteger).length !== 4) throw Error('Incomplete block quad')
  }
  return { vertices, faces }
}
