import anvil from '../../../assets/temple/26.2/models/block/anvil.json'
import iron from '../../../assets/temple/26.2/models/block/template_anvil.json'
import post from '../../../assets/temple/26.2/models/block/fence_post.json'
import side from '../../../assets/temple/26.2/models/block/fence_side.json'
import oakPost from '../../../assets/temple/26.2/models/block/oak_fence_post.json'
import oakSide from '../../../assets/temple/26.2/models/block/oak_fence_side.json'
import { texture } from './art'
import { surface } from './worldTextures'

// The supplied block models use sixteenths, +Y up, +Z south (toward the camera).
// Each bit selects the high end of an element's X, Y or Z interval. Corners
// start at the upper left when looking at the face from outside the block.
const corners = {
  south: [6, 7, 5, 4],
  north: [3, 2, 0, 1],
  west: [2, 6, 4, 0],
  east: [7, 3, 1, 5],
  up: [2, 3, 7, 6],
  down: [4, 5, 1, 0],
}
type Direction = keyof typeof corners
type Face = { texture: string; uv: number[]; rotation?: number }
type Element = { from: number[]; to: number[]; faces: Partial<Record<Direction, Face>> }

function model(elements: Element[], materials: Record<string, string>) {
  const vertices: { x: number; y: number; z: number }[] = []
  const faces = []
  for (const { from, to, faces: sides } of elements) {
    const base = vertices.length
    for (let i = 0; i < 8; i++) {
      vertices.push({
        x: ((i & 1 ? to : from)[0] - 8) / 16,
        y: (i & 2 ? to : from)[1] / 16,
        z: ((i & 4 ? to : from)[2] - 8) / 16,
      })
    }
    for (const dir of Object.keys(sides) as Direction[]) {
      const face = sides[dir]!
      const [u, v, r, b] = face.uv
      const turns = (face.rotation ?? 0) / 90
      // Rotate the vertex order so mirrored UVs and quarter turns both survive.
      const indices = corners[dir].map((_, i, order) => base + order[(i + turns) % 4])
      const name = materials[face.texture.slice(1)].split('/').pop()!
      faces.push({ dir, indices, name, u, v, r, b })
    }
  }
  return { vertices, faces }
}

export const blocks = {
  anvil: model(iron.elements, { ...iron.textures, ...anvil.textures }),
  post: model(post.elements, oakPost.textures),
  // Two neighboring oak posts each supply their own half of the rails.
  connected: model([...post.elements, ...side.elements], { ...oakPost.textures, ...oakSide.textures }),
}

type Point = { x: number; y: number; scale: number }
type Project = (x: number, y: number, z: number) => Point
type Block = ReturnType<typeof model>
type Quad = Block['faces'][number]

const tiles = new Map<string, Uint8ClampedArray>()
function tile(name: string) {
  let data = tiles.get(name)
  if (!data) {
    const c = surface(16, 16)
    c.drawImage(texture(name), 0, 0, 16, 16)
    data = c.getImageData(0, 0, 16, 16).data
    tiles.set(name, data)
  }
  return data
}

// Keep the depth buffer local to one block. Both screens already use a 2D
// canvas, so the eight independent cameras share a single small scratch tile.
function buffer(size: number) {
  const c = surface(size, size)
  const image = c.createImageData(size, size)
  const depth = new Float32Array(size * size)
  return { c, image, depth, size, pixels: new Uint32Array(image.data.buffer) }
}
let scratch: ReturnType<typeof buffer> | undefined

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: Block,
  project: Project,
  yaw = 0,
  terrain?: Uint32Array,
) {
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const ratio = ctx.canvas.width / 480
  let left = ctx.canvas.width,
    top = ctx.canvas.height,
    right = 0,
    bottom = 0
  const points = block.vertices.map(({ x, y, z }) => {
    const projected = project(x * cos + z * sin, y, z * cos - x * sin)
    const p = { x: projected.x * ratio, y: projected.y * ratio, scale: projected.scale }
    left = Math.min(left, p.x)
    top = Math.min(top, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
    return p
  })
  left = Math.max(0, Math.floor(left))
  top = Math.max(0, Math.floor(top))
  const w = Math.min(ctx.canvas.width, Math.ceil(right)) - left
  const h = Math.min(ctx.canvas.height, Math.ceil(bottom)) - top
  if (w <= 0 || h <= 0) return
  for (const p of points) {
    p.x -= left + 0.5
    p.y -= top + 0.5
  }
  // The broad overhead light stays fixed as the iron turns.
  const light = {
    up: 1.2,
    down: 0.53,
    south: 0.83 - sin * 0.18,
    north: 0.83 + sin * 0.18,
    west: 0.83 + cos * 0.18,
    east: 0.83 - cos * 0.18,
  }
  // The two fence orientations on the bridge have axis-aligned faces.
  if (terrain && (block === blocks.post || block === blocks.connected) && (yaw === 0 || yaw === Math.PI)) {
    const stride = ctx.canvas.width
    drawFence(terrain, stride, top * stride + left, w, h, block, points, light)
    return
  }
  if (!scratch || Math.max(w, h) > scratch.size) scratch = buffer(Math.max(192, w, h))
  const { c, image, depth, size } = scratch
  depth.fill(0, 0, h * size)
  image.data.fill(0, 0, h * size * 4)
  for (const face of block.faces) {
    const [a, b, d, e] = face.indices
    const shade = light[face.dir]
    triangle(scratch, points[a], points[b], points[d], face, shade, false)
    triangle(scratch, points[a], points[d], points[e], face, shade, true)
  }
  if (terrain) {
    // Copy just the covered pixels into the pending terrain upload.
    const src = scratch.pixels
    for (let y = 0; y < h; y++) {
      const start = (top + y) * ctx.canvas.width + left
      for (let x = 0; x < w; x++) {
        const color = src[y * size + x]
        if (color) terrain[start + x] = color
      }
    }
    return
  }
  c.putImageData(image, 0, 0, 0, 0, w, h)
  ctx.drawImage(c.canvas, 0, 0, w, h, left / ratio, top / ratio, w / ratio, h / ratio)
}

// An upright fence has constant depth down each side column and along
// each cap row. Only the other axis needs perspective-correct sampling.
// Keep depth local because the two rails intersect their center post.
const edgeTolerance = 1e-6
let depths = new Float32Array(0)
const oak = new Map<number, Uint32Array>()
function drawFence(
  terrain: Uint32Array,
  stride: number,
  base: number,
  w: number,
  h: number,
  block: Block,
  points: Point[],
  light: Record<Direction, number>,
) {
  if (depths.length < w * h) depths = new Float32Array(Math.max(1024, w * h))
  depths.fill(0, 0, w * h)
  for (const face of block.faces) {
    const [ia, ib, id, ie] = face.indices
    const a = points[ia],
      b = points[ib],
      d = points[id],
      e = points[ie]
    if ((b.x - a.x) * (e.y - a.y) <= 0) continue
    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, d.x, e.x)))
    const right = Math.min(w - 1, Math.floor(Math.max(a.x, b.x, d.x, e.x)))
    const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, d.y, e.y)))
    const bottom = Math.min(h - 1, Math.floor(Math.max(a.y, b.y, d.y, e.y)))
    if (left > right || top > bottom) continue
    const shade = light[face.dir]
    let source = oak.get(shade)
    if (!source) {
      const rgba = tile(face.name).map((value, i) => (i % 4 === 3 ? 255 : value * shade))
      source = new Uint32Array(rgba.buffer)
      oak.set(shade, source)
    }
    // Match the triangles' edge tolerance on sloped boundaries.
    if (face.dir === 'up' || face.dir === 'down') {
      for (let y = top; y <= bottom; y++) {
        const t = (y - a.y) / (e.y - a.y)
        const scale = a.scale + t * (e.scale - a.scale)
        const start = a.x + t * (e.x - a.x)
        const end = b.x + t * (d.x - b.x)
        const row = ((face.v + ((face.b - face.v) * t * e.scale) / scale) | 0) * 16
        // A half turn reverses both axes of the cap.
        const edgeA = start - (d.x - e.x) * edgeTolerance
        const edgeB = end + (b.x - a.x) * edgeTolerance
        const first = Math.max(left, Math.ceil(Math.min(edgeA, edgeB)))
        const last = Math.min(right, Math.floor(Math.max(edgeA, edgeB)))
        const du = (face.r - face.u) / (end - start)
        for (let x = first; x <= last; x++) {
          const i = y * w + x
          if (scale <= depths[i]) continue
          depths[i] = scale
          terrain[base + y * stride + x] = source[row + ((face.u + (x - start) * du) | 0)]
        }
      }
    } else {
      for (let x = left; x <= right; x++) {
        const t = (x - a.x) / (b.x - a.x)
        const scale = a.scale + t * (b.scale - a.scale)
        const start = a.y + t * (b.y - a.y)
        const end = e.y + t * (d.y - e.y)
        const col = (face.u + ((face.r - face.u) * t * b.scale) / scale) | 0
        const first = Math.max(top, Math.ceil(start - (d.y - b.y) * edgeTolerance))
        const last = Math.min(bottom, Math.floor(end + (e.y - a.y) * edgeTolerance))
        const dv = (face.b - face.v) / (end - start)
        for (let y = first; y <= last; y++) {
          const i = y * w + x
          if (scale <= depths[i]) continue
          depths[i] = scale
          terrain[base + y * stride + x] = source[col + Math.min(15, (face.v + (y - start) * dv) | 0) * 16]
        }
      }
    }
  }
}

// Screen-space barycentric weights become perspective correct after weighting
// by the course camera's scale (focal length / depth). Larger scale wins.
function triangle(
  target: ReturnType<typeof buffer>,
  a: Point,
  b: Point,
  c: Point,
  face: Quad,
  shade: number,
  second: boolean,
) {
  const bx = b.x - a.x,
    by = b.y - a.y
  const cx = c.x - a.x,
    cy = c.y - a.y
  const area = bx * cy - by * cx
  if (area <= 0) return
  const { size, depth, image } = target
  const rgba = image.data
  const source = tile(face.name)
  const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)))
  const x1 = Math.min(size - 1, Math.floor(Math.max(a.x, b.x, c.x)))
  const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)))
  const y1 = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y)))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const wb = ((x - a.x) * cy - (y - a.y) * cx) / area
      const wc = ((y - a.y) * bx - (x - a.x) * by) / area
      const wa = 1 - wb - wc
      if (Math.min(wa, wb, wc) < -edgeTolerance) continue
      const i = y * size + x
      const s = wb * b.scale,
        t = wc * c.scale
      const scale = wa * a.scale + s + t
      if (scale <= depth[i]) continue
      depth[i] = scale
      const u = face.u + ((face.r - face.u) * (second ? s : s + t)) / scale
      const v = face.v + ((face.b - face.v) * (second ? s + t : t)) / scale
      const j = 4 * (Math.min(15, u | 0) + 16 * Math.min(15, v | 0))
      rgba[4 * i] = source[j] * shade
      rgba[4 * i + 1] = source[j + 1] * shade
      rgba[4 * i + 2] = source[j + 2] * shade
      rgba[4 * i + 3] = 255
    }
  }
}
