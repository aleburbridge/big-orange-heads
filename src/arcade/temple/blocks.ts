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
  if (!scratch || Math.max(w, h) > scratch.size) scratch = buffer(Math.max(192, w, h))
  const { c, image, depth, size } = scratch
  depth.fill(0, 0, h * size)
  image.data.fill(0, 0, h * size * 4)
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
      if (Math.min(wa, wb, wc) < -1e-6) continue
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
