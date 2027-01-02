// Rebuild the Genie rig from the supplied Auckland Museum GLB. See README.md.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import meshoptimizer from 'meshoptimizer'

assert(process.argv[2], 'Pass the path to little_blue_penguin__korora.glb')
const source = readFileSync(process.argv[2])
assert.equal(
  createHash('sha256').update(source).digest('hex'),
  '4ba6f49c006f5f5e40456c499d875d578bc2259f7a38e0a224aa78080e8852df',
  'Expected the original Sketchfab export',
)
const end = 20 + source.readUInt32LE(12)
const scan = JSON.parse(source.subarray(20, end))
function view(i) {
  const { byteOffset = 0, byteLength } = scan.bufferViews[i]
  return source.subarray(end + 8 + byteOffset, end + 8 + byteOffset + byteLength)
}
function attribute(id) {
  const a = scan.accessors[id]
  const rows = { SCALAR: 1, VEC2: 2, VEC3: 3 }
  const data = view(a.bufferView)
  const Type = a.componentType === 5126 ? Float32Array : Uint32Array
  return new Type(data.buffer, data.byteOffset + (a.byteOffset ?? 0), rows[a.type] * a.count)
}

// Reunite the exporter's three batches before simplifying. Keep texture islands distinct.
const vertices = [],
  indices = [],
  lookup = new Map()
for (const mesh of scan.meshes) {
  const { attributes, indices: triangles } = mesh.primitives[0]
  const p = attribute(attributes.POSITION)
  const n = attribute(attributes.NORMAL)
  const uv = attribute(attributes.TEXCOORD_0)
  const remap = []
  for (let i = 0; i < p.length / 3; i++) {
    const key = p.subarray(3 * i, 3 * i + 3) + '/' + uv.subarray(2 * i, 2 * i + 2)
    if (!lookup.has(key)) {
      lookup.set(key, vertices.length)
      vertices.push({
        p: [...p.subarray(3 * i, 3 * i + 3)],
        n: [...n.subarray(3 * i, 3 * i + 3)],
        uv: [...uv.subarray(2 * i, 2 * i + 2)],
      })
    }
    remap.push(lookup.get(key))
  }
  for (const i of attribute(triangles)) indices.push(remap[i])
}

const simplify = meshoptimizer.MeshoptSimplifier
await simplify.ready
simplify.useExperimentalFeatures = true
const [triangles, error] = simplify.simplifyWithAttributes(
  Uint32Array.from(indices),
  Float32Array.from(vertices.flatMap((v) => v.p)),
  3,
  Float32Array.from(vertices.flatMap((v) => v.uv)),
  2,
  [1, 1],
  null,
  18000 * 3,
  0.008,
)
const used = [...new Set(triangles)]
assert(used.length < 65536)
const map = new Map(used.map((v, i) => [v, i]))
const faces = Uint16Array.from(triangles, (v) => map.get(v))
console.log(used.length, 'vertices,', faces.length / 3, 'triangles, relative error', error)

// Joint pivots in world units. The feet stay planted when the pelvis rotates.
const bones = [
  ['Root', [0, 0, 0], [1, 5, 6]],
  ['Body', [0, 0.28, 0.08], [2, 3, 4]],
  ['Head', [0, 1.33, -0.19]],
  ['FlipperL', [-0.4, 0.77, 0]],
  ['FlipperR', [0.38, 0.7, -0.025]],
  ['FootL', [-0.163, 0.077, 0.06]],
  ['FootR', [0.192, 0.077, 0.005]],
]

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const m = scan.nodes[0].matrix
const orient = ([x, y, z], w) => [x, m[5] * y + m[9] * z + m[13] * w, m[6] * y + m[10] * z + m[14] * w]
const turn = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
const bird = used.map((i) => {
  const { p, n, uv } = vertices[i]
  const [x, y, z] = orient(p, 1)
  // Relax the specimen's rightward glance into a forward neutral pose.
  const neck = smooth(21, 72, y)
  const angle = 0.405 * neck
  const pos = turn([x - 2 * neck, y, z - 4 * neck], angle)
  pos[2] += 4 * neck - 36
  const left = x < 0
  const ankle = smooth(-94, -112, y) * smooth(65, 51, z)
  // Follow each flipper's inner edge. The right wing lies closer to the breast.
  const wing = left ? smooth(55, 68, -x) * smooth(9, -23, y) : smooth(54, 63, x) * smooth(-9, -42, y)
  const w = [0, 0, neck, left ? wing : 0, left ? 0 : wing, left ? ankle : 0, left ? 0 : ankle]
  w[1] = 1 - neck - wing - ankle
  return { pos, normal: turn(orient(n, 0), angle), uv, w }
})

// Diffuse across the surface rather than across the gap between wing and torso.
// All copies of a vertex on a UV seam must follow precisely the same bones.
const neighbors = new Map()
const groups = bird.map((v) => {
  const key = v.pos.join(',')
  if (!neighbors.has(key)) neighbors.set(key, new Map())
  return neighbors.get(key)
})
for (let i = 0; i < faces.length; i += 3) {
  for (let j = 0; j < 3; j++) {
    const a = faces[i + j],
      b = faces[i + ((j + 1) % 3)]
    const influence = 1 / Math.hypot(...bird[a].pos.map((x, k) => x - bird[b].pos[k]))
    groups[a].set(b, influence)
    groups[b].set(a, influence)
  }
}
for (let step = 0; step < 28; step++) {
  const next = groups.map((adj) => {
    const w = Array(bones.length).fill(0)
    let total = 0
    for (const [j, weight] of adj) {
      total += weight
      for (let k = 0; k < bones.length; k++) w[k] += weight * bird[j].w[k]
    }
    return w.map((x) => x / total)
  })
  bird.forEach((v, i) => {
    v.w = v.w.map((x, j) => (x + next[i][j]) * 0.5)
  })
}

const ground = Math.min(...bird.map((v) => v.pos[1]))
const scale = 1.8 / (Math.max(...bird.map((v) => v.pos[1])) - ground)
for (const v of bird) {
  v.pos[1] -= ground
  v.pos = v.pos.map((x) => x * scale)
  v.joints = v.w
    .map((_, i) => i)
    .sort((a, b) => v.w[b] - v.w[a])
    .slice(0, 4)
  const total = v.joints.reduce((s, j) => s + v.w[j], 0)
  assert(total > 0.999)
  v.weights = v.joints.map((i) => v.w[i] / total)
  v.joints = v.joints.map((joint, i) => (v.weights[i] ? joint : 0))
}

const nodes = bones.map(([name, pos, children], i) => {
  const parent = bones.find(([, , kids]) => kids?.includes(i))
  return { name, children, translation: pos.map((x, j) => x - (parent?.[1][j] ?? 0)) }
})
const inverse = bones.flatMap(([, [x, y, z]]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1])

// Package one indexed mesh and the original PNG in a self-contained glTF 2.0 file.
const chunks = [],
  bufferViews = [],
  accessors = []
let size = 0
function append(bytes, target) {
  const byteLength = bytes.byteLength
  const id = bufferViews.push({ buffer: 0, byteOffset: size, byteLength, target }) - 1
  const pad = (4 - (byteLength % 4)) % 4
  chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, byteLength), Buffer.alloc(pad))
  size += byteLength + pad
  return id
}
function accessor(data, type, componentType = 5126, bounds = false) {
  const columns = { MAT4: 16, VEC4: 4, VEC3: 3, VEC2: 2, SCALAR: 1 }[type]
  const target = type === 'MAT4' ? undefined : type === 'SCALAR' ? 34963 : 34962
  const a = { bufferView: append(data, target), componentType, count: data.length / columns, type }
  if (bounds) {
    const axes = [0, 1, 2].map((i) => data.filter((_, j) => j % 3 === i))
    a.min = axes.map((axis) => Math.min(...axis))
    a.max = axes.map((axis) => Math.max(...axis))
  }
  return accessors.push(a) - 1
}
const floats = (key) => Float32Array.from(bird.flatMap((v) => v[key]))
const attributes = {
  POSITION: accessor(floats('pos'), 'VEC3', 5126, true),
  NORMAL: accessor(floats('normal'), 'VEC3'),
  TEXCOORD_0: accessor(floats('uv'), 'VEC2'),
  JOINTS_0: accessor(Uint8Array.from(bird.flatMap((v) => v.joints)), 'VEC4', 5121),
  WEIGHTS_0: accessor(floats('weights'), 'VEC4'),
}
const result = {
  asset: {
    version: '2.0',
    generator: 'Big Orange Heads',
    extras: {
      ...scan.asset.extras,
      changes:
        'Simplified, reposed, rescaled and skinned for animation. Converted material to metallic-roughness.',
    },
  },
  scene: 0,
  scenes: [{ nodes: [0, nodes.length] }],
  nodes: [...nodes, { name: 'Korora', mesh: 0, skin: 0 }],
  skins: [
    {
      joints: bones.map((_, i) => i),
      skeleton: 0,
      inverseBindMatrices: accessor(Float32Array.from(inverse), 'MAT4'),
    },
  ],
  meshes: [{ primitives: [{ attributes, indices: accessor(faces, 'SCALAR', 5123), material: 0 }] }],
  materials: [
    {
      name: 'Plumage',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.9, 0.9, 0.9, 1],
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.86,
      },
    },
  ],
  textures: [{ source: 0 }],
  images: [{ bufferView: append(view(scan.images[0].bufferView)), mimeType: 'image/png' }],
  accessors,
  bufferViews,
  buffers: [{ byteLength: size }],
}
const json = Buffer.from(JSON.stringify(result))
const jsonSize = (json.length + 3) & ~3
const header = Uint32Array.of(0x46546c67, 2, 28 + jsonSize + size, jsonSize, 0x4e4f534a)
const binary = Uint32Array.of(size, 0x004e4942)
writeFileSync(
  'assets/models/penguins/korora.glb',
  Buffer.concat([
    Buffer.from(header.buffer),
    json,
    Buffer.alloc(jsonSize - json.length, 32),
    Buffer.from(binary.buffer),
    ...chunks,
  ]),
)
