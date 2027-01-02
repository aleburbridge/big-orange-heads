import { readFile } from 'node:fs/promises'

// Both the block models and the Genie gallery use packed binary GLB accessors.
export function readGlb(bytes) {
  if (
    bytes.toString('ascii', 0, 4) !== 'glTF' ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.toString('ascii', 16, 20) !== 'JSON'
  ) {
    throw new Error('Expected a glTF 2.0 binary')
  }
  const end = 20 + bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.toString('utf8', 20, end))
  if (bytes.toString('ascii', end + 4, end + 8) !== 'BIN\0') throw new Error('Missing GLB buffer')
  const data = new DataView(bytes.buffer, bytes.byteOffset + end + 8, bytes.readUInt32LE(end))
  function accessor(index) {
    const { bufferView, componentType, count, type, byteOffset = 0 } = doc.accessors[index]
    const view = doc.bufferViews[bufferView]
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type]
    const component = {
      5121: [1, 'getUint8'],
      5123: [2, 'getUint16'],
      5125: [4, 'getUint32'],
      5126: [4, 'getFloat32'],
    }[componentType]
    if (!size || !component) throw new Error('Unsupported geometry accessor')
    const [width, read] = component
    const stride = view.byteStride ?? size * width
    const start = (view.byteOffset ?? 0) + byteOffset
    return Array.from({ length: count }, (_, i) => {
      const offset = start + i * stride
      return size === 1
        ? data[read](offset, true)
        : Array.from({ length: size }, (_, j) => data[read](offset + j * width, true))
    })
  }
  return { doc, accessor }
}

// Restore hundredths of a canvas unit after the GLB's single-precision round trip.
function canvasPoint([x, y, z]) {
  return [x, -y, z].map((value) => Math.round(value * 10000) / 100)
}

function genieGeometry({ doc, accessor }) {
  const meshes = {}
  for (const {
    name,
    extras,
    primitives: [primitive],
  } of doc.meshes) {
    const vertices = accessor(primitive.attributes.POSITION).map(canvasPoint)
    const { panels, sizes, surfaces, targetNames, ...metadata } = extras
    const indices = accessor(panels)
    let offset = 0
    const faces = sizes.map((size, i) => {
      const panel = indices.slice(offset, offset + size)
      offset += size
      return [...panel, surfaces[i]]
    })
    const mesh = { vertices, faces, ...metadata }
    for (const [i, target] of (primitive.targets ?? []).entries()) {
      const offsets = []
      for (const [index, point] of accessor(target.POSITION).entries()) {
        const delta = canvasPoint(point)
        if (delta.some(Boolean)) offsets.push([index, ...delta])
      }
      mesh[targetNames[i]] = offsets
    }
    meshes[name] = mesh
  }
  if (doc.extras?.digits) {
    const faces = meshes.point.faces
    for (const pose of Object.values(meshes)) delete pose.faces
    return { ...doc.extras, faces, poses: meshes }
  }
  return doc.meshes.length === 1 ? meshes[doc.meshes[0].name] : meshes
}

export function modelGeometry() {
  return {
    name: 'model-geometry',
    enforce: 'pre',
    async load(id) {
      if (!id.endsWith('.glb?geometry')) return
      const path = id.slice(0, -'?geometry'.length)
      this.addWatchFile(path)
      const model = readGlb(await readFile(path))
      const data = path.includes('/temple/')
        ? (await import('./temple-geometry.mjs')).blockGeometry(model)
        : genieGeometry(model)
      return 'export default ' + JSON.stringify(data)
    },
  }
}
