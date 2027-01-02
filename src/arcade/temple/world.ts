import { terrain } from './terrain'
import { texture } from './art'
import { blocks, drawBlock } from './blocks'
import { finish, type Course } from './course'
import { materials, surface, texels } from './worldTextures'
import { drawStream } from './stream'

type Scene = {
  course: Course
  distance: number
  lane: number
  time: number
  collapse: number
  reduced: boolean
  small: boolean
  intro?: number
}

const width = 480
const height = 854
const laneWidth = 1.4
const wall = 5.8
const lava = -6
const depthLimit = 31
const end = finish + 4.5
const fog = '#81482e'
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const portSpacing = 4

// One off-axis perspective camera. Keeping vertical edges parallel allows
// horizontal scanlines on the road and vertical ones on the two canyon walls.
function camera(scene: Scene) {
  const sweep = scene.reduced ? 0 : (scene.intro ?? 0)
  const dive = scene.reduced ? 0 : scene.collapse
  const running = scene.reduced ? 0 : (1 - sweep) * clamp((finish - scene.distance) / 12)
  // Look into a bend without moving the paws or changing the swipe targets.
  const pan = running * (36 * Math.sin(scene.distance * 0.19) + 26 * scene.lane)
  const horizon = 104 + 157 * sweep - 620 * dive + running * 21 * Math.sin(scene.distance * 0.27)
  const centre = 240 + 216 * sweep + pan
  // The host panels crop the sides in narrow layouts. Keep a whole cat in
  // frame even on an outside lane, with less lateral travel in reduced motion.
  const tracking = scene.small ? (scene.reduced ? 0.45 : 0.8) : scene.reduced ? 0 : 0.34
  const eye = 2.6 * sweep + pan / 96 + scene.lane * tracking
  const focal = 566 + 700 * dive
  const near = focal / 96
  const altitude = (635 - 147 * dive - horizon) / 96
  const vertical = 1 - dive * 0.7
  function point(x: number, ahead: number, y = 0) {
    const scale = focal / Math.max(1, near + ahead)
    return { x: centre + (x - eye) * scale, y: horizon + (altitude - y * vertical) * scale, scale }
  }
  const project = (lane: number, ahead: number, y = 0, offsetX = 0) =>
    point(lane * laneWidth + offsetX, ahead, y)
  return { horizon, centre, eye, focal, near, altitude, vertical, point, project }
}

let textures: ReturnType<typeof materials> | undefined
type Pool = {
  time: number
  rasters: ReturnType<typeof terrain>[]
  buffers: CanvasRenderingContext2D[]
  images: Map<string, CanvasRenderingContext2D>
}
// A host draws all seats at one tick. Share identical scenery within that
// tick and let both the course and its scratch canvases go at round end.
const pools = new WeakMap<Course, Pool>()

/** Draw behind the actors, then project their lane, relative distance and elevation into the same frame. */
export function drawWorld(ctx: CanvasRenderingContext2D, scene: Scene) {
  const lens = camera(scene)
  let pool = pools.get(scene.course)
  if (!pool) {
    pool = { time: scene.time, rasters: [], buffers: [], images: new Map() }
    pools.set(scene.course, pool)
  }
  if (pool.time !== scene.time) {
    pool.images.clear()
    pool.time = scene.time
  }
  const key = [scene.distance, scene.lane, scene.intro, scene.collapse, scene.reduced, scene.small].join('/')
  // Limit the background work for eight simultaneous views. The caller
  // still paints the actors, pickups and HUD at the display resolution.
  const step = scene.small ? 3 : 2
  let c = pool.images.get(key)
  if (!c) {
    if (!scene.small || pool.images.size === 8) pool.images.clear()
    const slot = scene.small ? pool.images.size + 1 : 0
    c = pool.buffers[slot] ??= surface(width / step, Math.ceil(height / step))
    c.setTransform(1 / step, 0, 0, 1 / step, 0, 0)
    const raster = (pool.rasters[step] ??= terrain(c.canvas.width, c.canvas.height))
    const view = painter(c, scene, lens, step, raster)
    cavern(view)
    bridge(view)
    atmosphere(view)
    pool.images.set(key, c)
  }
  ctx.drawImage(c.canvas, 0, 0, width / step, height / step, 0, 0, width, height)
  return lens.project
}

function painter(
  c: CanvasRenderingContext2D,
  scene: Scene,
  lens: ReturnType<typeof camera>,
  step: number,
  raster: ReturnType<typeof terrain>,
) {
  const tex = (textures ??= materials())
  const { distance } = scene
  const time = scene.reduced ? 0 : scene.time
  const { point, vertical, eye } = lens
  const back = end - distance

  const flame = (x: number, y: number, size: number, alpha = 1) => {
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = alpha
    c.drawImage(tex.bloom, x - size, y - size, size * 2, size * 2)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  }

  // A narrow cube has three visible planes. The cap is projected between
  // its near and far edges, to keep the stonework planted on the path.
  function cube(x: number, z: number, y: number, w: number, d: number, h: number, dark = false) {
    const a = point(x - w / 2, z - d / 2, y)
    const b = point(x - w / 2, z + d / 2, y)
    const sw = w * a.scale
    const sh = h * a.scale * vertical
    if (
      a.x + sw < -50 ||
      a.x > width + 50 ||
      Math.min(a.y, b.y) > height ||
      Math.max(a.y + sh, b.y + h * b.scale * vertical) < 0
    )
      return
    const u = (Math.round(z + distance + 16) % 6) * texels
    const ax = a.x / step,
      ay = a.y / step,
      bx = b.x / step,
      by = b.y / step
    const aw = sw / step,
      bw = (w * b.scale) / step
    raster.rect(tex.brick, u, 0, w * texels, h * texels, ax, (a.y - 0.5) / step, aw, (sh + 1) / step, dark)
    const side = x < eye ? w : 0
    raster.side(
      ax + (side * a.scale) / step,
      ay,
      sh / step,
      bx + (side * b.scale) / step,
      by,
      (h * b.scale * vertical) / step,
    )
    if (ay > by) {
      raster.top(ax, bx, aw, bw, ay, by, dark)
      const left = Math.max(ax, bx),
        right = Math.min(ax + aw, bx + bw)
      if (right > left) raster.rect(tex.deck, u, 5, w * texels, d * texels, left, by, right - left, ay - by)
    }
    raster.line(ax, ay, aw, Math.max(1, a.scale * 0.019) / step)
  }

  return { raster, c, scene, lens, step, time, tex, flame, cube, back }
}
export type View = ReturnType<typeof painter>

function cavern({ raster, scene, lens, step, time, tex, cube, back }: View) {
  const { distance } = scene
  const { point, centre, horizon, altitude, vertical, focal, near, eye } = lens
  raster.clear()
  for (const sign of [-1, 1]) {
    const dx = sign * wall - eye
    const lip = point(sign * wall, Math.min(depthLimit, back)).x
    const column = step * 2
    for (
      let x = sign < 0 ? 0 : Math.max(0, Math.ceil(lip / column) * column);
      x < Math.min(width, sign < 0 ? lip : width);
      x += column
    ) {
      const s = (x + column * 0.5 - centre) / dx
      const z = focal / s - near + distance
      const u = Math.min(tex.wall.width - 1, ((z + 16) * texels) % tex.wall.width)
      raster.column(
        tex.wall,
        u,
        x / step,
        (horizon + (altitude - 12 * vertical) * s) / step,
        (22 * vertical * s) / step,
      )
    }
    // Each stretch of cliff has its own profile. Leave a clear band through
    // the middle for the dispensers, and let the vault overhang the parapets.
    for (let row = Math.floor((distance + Math.min(depthLimit, back)) / 3) * 3; row > distance; row -= 3) {
      const z = row - distance
      const ledge = sign * (wall - 0.21)
      const ridge = Math.abs(Math.sin(row * 7.31 + sign))
      cube(ledge, z, 0.64, 0.84, 1.14, 1.65)
      cube(ledge, z, -0.99, 0.68, 0.82, 0.8, true)
      if (ridge < 0.72) cube(ledge, z, -1.76, 0.5, 0.65, 1.4)
      cube(ledge, z, 13, 0.82, 1.21, 7 + ridge, true)
      cube(ledge - sign * 0.13, z, 6 - ridge, 1.15, 1.56, 0.3)
      cube(ledge, z + ridge, -4 - ridge, 0.6 + ridge, 1.44, 3, true)
      if (ridge > 0.44) cube(ledge - sign * 0.55, z + 1, -5.4, 0.95, 1.7, 1.9, true)
    }
    raster.shade(centre / step, (dx * 83) / step)
  }
  const river = tex.river(time)
  const riverHeight = altitude - lava * vertical
  const waterline = Math.max(0, Math.floor(point(0, depthLimit - 3, lava).y / step) * step)
  for (let y = waterline; y < height; y += step) {
    const s = (y - horizon) / riverHeight
    const z = focal / s - near + distance
    const u = (eye - centre / s + 16) * 8
    const v = ((z + time * 0.35) * 8 + 191) % 191
    const x = Math.max(0, centre - (eye + wall - 1.05) * s)
    const w = Math.min(width, centre + (wall - 1.05 - eye) * s) - x
    raster.span(
      river,
      u + (x * 8) / s,
      Math.floor(v + 0.43) % river.height,
      (step * 8) / s,
      x / step,
      y / step,
      w / step,
      Math.round(256 * clamp((y - waterline) / 148)),
    )
  }
}

function ports({ c, scene, lens, tex, flame, back }: View) {
  const { distance } = scene
  const { point, vertical } = lens
  if (back < depthLimit) {
    const p = point(0, back)
    const w = p.scale * (wall + 0.12)
    c.drawImage(tex.end, p.x - w, p.y - 12 * p.scale * vertical, w * 2, 12 * p.scale * vertical)
    c.globalAlpha = clamp((back - 5) / (depthLimit - 5))
    c.fillStyle = fog
    c.fillRect(p.x - w, 0, w * 2, p.y)
    c.globalAlpha = 1
  }

  // A lit bank of ports foreshadows the next arrow volley.
  const farPort = Math.floor(Math.min(finish, distance + depthLimit) / portSpacing) * portSpacing
  for (const sign of [-1, 1]) {
    for (let row = farPort; row >= distance; row -= portSpacing) {
      const z = row - distance
      const a = point(sign * wall, z - 0.5, 4)
      const b = point(sign * wall, z + 0.5, 4)
      if (b.x < -30 || b.x > width + 30 || a.y > height) continue
      const w = Math.abs(b.x - a.x)
      const x = Math.min(a.x, b.x)
      const s = a.scale * vertical
      const lit = scene.course.volleys.some(
        (v) => v - distance < 8 && v - distance >= -1.5 && Math.abs(row - v) < 17,
      )
      c.globalAlpha = clamp((depthLimit - z) / 20)
      c.drawImage(texture('dispenser_front'), x, a.y + s, w, s)
      c.drawImage(texture(lit ? 'redstone_lamp_on' : 'redstone_lamp'), x, a.y, w, s)
      c.globalAlpha = 1
      if (lit) flame(x + w * 0.5, a.y + s * 0.48, s * 1.25, 0.94 * clamp((depthLimit - z) / 20))
    }
  }
}

function bridge(view: View) {
  const { raster, c, scene, lens, step, time, tex, flame, cube } = view
  const { distance, collapse } = scene
  const { point, centre, horizon, altitude, vertical, eye } = lens
  // Most views need just one upload. A cross-stream cuts the bridge in
  // two. Composite the far bank before drawing the flow, then the near
  // bank on top. The finish wall also belongs behind the collapsing floor.
  const lights: (() => void)[] = []
  let foreground = false
  function flush(more = true) {
    if (foreground) raster.overlay(c, step)
    else {
      c.putImageData(raster.image, 0, 0)
      ports(view)
    }
    // The glow and shadow textures already have a soft falloff. Keep
    // filtering for the smaller torch and lantern sprites.
    c.imageSmoothingEnabled = false
    for (const light of lights) light()
    c.imageSmoothingEnabled = true
    lights.length = 0
    if (more) raster.clear(true)
    foreground = true
  }
  if (view.back < depthLimit) flush()
  function post(x: number, z: number, fire: boolean, lantern: boolean, neighbor: number) {
    const p = point(x, z, 1.65)
    if (p.x < -60 || p.x > width + 60 || p.y > height) return
    const s = p.scale
    drawBlock(
      c,
      neighbor ? blocks.connected : blocks.post,
      (dx, dy, dz) => point(x + dx, z - dz, dy),
      neighbor < 0 ? Math.PI : 0,
      raster.data,
    )
    lights.push(() => {
      const shadow = point(x, z)
      if (fire) flame(shadow.x, shadow.y, s * 1.76, 0.18)
      c.drawImage(
        tex.shadow,
        x < 0 ? 40 : 0,
        0,
        40,
        80,
        shadow.x - (x > 0 ? 1.22 * s : 0),
        shadow.y - 0.72 * s,
        1.22 * s,
        1.15 * s,
      )
      if (!fire) return
      const h = s * vertical * 0.65
      c.imageSmoothingEnabled = true
      if (lantern)
        c.drawImage(texture('lantern'), 0, 0, 16, 16, p.x - s * 0.52, p.y - h * 0.3, s * 1.04, h * 1.3)
      else c.drawImage(texture('torch'), 6, 5, 4, 11, p.x - s * 0.15, p.y, s * 0.3, h)
      c.imageSmoothingEnabled = false
      const a = p.y + h * (lantern ? 0.36 : 0)
      flame(p.x, a + h * 0.16, s * (1.18 + 0.05 * Math.sin(time * 13 + z)), 0.91)
    })
  }

  // Paint from back to front. A missing stretch exposes the face of the
  // next slab and the columns below it, directly over the molten river.
  for (let row = Math.min(finish + 4, Math.floor(distance + depthLimit)); row >= distance - 4; row--) {
    const z = row - distance
    const nearEdge = point(0, z - 0.5)
    const farEdge = point(0, z + 0.5)
    if (scene.course.streamAt(row)) {
      // Both rows belong to one volume. The inlet still towers over the
      // camera after the near bank passes below the bottom of the screen.
      if (!scene.course.streamAt(row - 1)) drawStream(view, row, laneWidth * 1.5, lava, flush)
      continue
    }
    // A torch can still be visible after its paving stone passes the camera.
    if (farEdge.y > height && point(0, z + 0.5, 1.8).y > height) continue
    const landing = row >= finish - 4
    const trap = collapse > 0 && Math.abs(finish - row) <= 2
    const wide = landing || row < 2
    const half = wide ? 3.5 : laneWidth * 1.5
    const occupied = (lane: number) => wide || scene.course.floorAt(row, lane)
    const y0 = Math.max(0, Math.round(farEdge.y / step) * step)
    const y1 = Math.min(height, Math.round(nearEdge.y / step) * step)
    function road(left: number, right: number) {
      if (y0 >= height) return
      const w = right - left
      const x = nearEdge.x + left * nearEdge.scale
      const sw = w * nearEdge.scale
      const s = nearEdge.scale * vertical
      const v = ((16 - (row % 16)) % 16) * texels
      if (row % 4 === 0 || (landing && row === finish - 4)) {
        for (const dx of [left + 0.46, right - 0.46]) {
          cube(dx, z, -0.81, 0.92, 0.77, -lava)
        }
      }
      if (y1 < height)
        raster.rect(tex.brick, 0, v, w * texels, texels, x / step, y1 / step, sw / step, s / step)
      for (let y = y0; y < y1; y += step) {
        const scale = (y + step * 0.5 - horizon) / altitude
        const depth = clamp((nearEdge.y - y) / (nearEdge.y - farEdge.y))
        raster.span(
          tex.deck,
          (left + 3.5) * texels,
          v + Math.round((texels - 1) * depth),
          (step * texels) / scale,
          (centre + (left - eye) * scale) / step,
          y / step,
          (w * scale) / step,
        )
      }
    }
    if (trap) {
      road(-half, -2.1)
      road(2.1, half)
      for (let k = -2; k <= 2; k++) {
        const delay = (Math.sin(k * 14 + row * 45) + 1) * 0.08
        const fall = clamp((collapse - delay) * 1.5)
        if (fall < 1) cube(k * 0.84 + fall * Math.sin(k + row), z, -fall * fall * 9, 0.84, 0.98, 0.87, true)
      }
    } else if (wide || occupied(0)) {
      road(occupied(-1) ? -half : -laneWidth / 2, occupied(1) ? half : laneWidth / 2)
    } else {
      for (const k of [-1, 0, 1]) if (occupied(k)) road((k - 0.5) * laneWidth, (k + 0.5) * laneWidth)
    }
    if (scene.course.streamAt(row + 1) || scene.course.streamAt(row - 1)) continue
    // Short fence sections follow the outermost intact blocks. End them
    // before the inlet, a broken lane or a change in deck width.
    if (landing ? Math.abs(row - finish) !== 3 : wide || row % 3 === 2) continue
    for (const sign of [-1, 1]) {
      if (!occupied(sign)) continue
      const adjacent = row % 3 === 0 ? 1 : -1
      const next = row + adjacent
      const connected =
        !landing &&
        next < finish - 4 &&
        scene.course.floorAt(next, sign) &&
        !scene.course.streamAt(next + adjacent)
      if (!landing && adjacent < 0 && !connected) continue
      post(sign * (half - 0.125), z, landing || row % 6 === 0, landing, connected ? adjacent : 0)
    }
  }
  flush(false)
}

// One pair of gradients per scenery resolution. Only the fog's position and
// opacity change as the camera follows the runner toward the far wall.
const layers: ReturnType<typeof atmosphereLayers>[] = []
function atmosphereLayers(step: number) {
  const size = Math.ceil(368 / step)
  const mist = surface(size, size)
  mist.scale(size / 368, size / 368)
  const veil = mist.createRadialGradient(184, 184, 38, 184, 184, 184)
  veil.addColorStop(0, fog)
  veil.addColorStop(1, '#81482e00')
  mist.fillStyle = veil
  mist.fillRect(0, 0, 368, 368)

  const vignette = surface(width / step, Math.ceil(height / step))
  vignette.scale(1 / step, 1 / step)
  const tint = vignette.createRadialGradient(240, 490, 50, 240, 490, 425)
  tint.addColorStop(0, '#dda9700d')
  tint.addColorStop(0.6, '#45180921')
  tint.addColorStop(1, '#2509074a')
  vignette.fillStyle = tint
  vignette.fillRect(0, 0, width, height)
  return { mist: mist.canvas, vignette: vignette.canvas }
}

function atmosphere({ c, scene, lens, step, time, tex, back }: View) {
  const { distance } = scene
  const { point, centre } = lens
  const { mist, vignette } = (layers[step] ??= atmosphereLayers(step))
  if (back > 9) {
    c.globalAlpha = clamp((back - 9) / 16)
    c.drawImage(mist, centre - 184, point(0, depthLimit).y - 184, 368, 368)
    c.globalAlpha = 1
  }
  c.drawImage(vignette, 0, 0, width, vignette.height * step)
  if (!scene.reduced) {
    // All sparks share one additive blend.
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = 0.6
    for (let i = 0; i < 34; i++) {
      const p = point(
        4.8 * Math.sin(i * 244),
        ((((i * 7.41 - distance) % 24) + 24) % 24) - 2,
        ((i * 7.1 + time * 0.7) % 10) - 4,
      )
      if (p.x < 0 || p.x >= width || p.y < 0 || p.y >= height) continue
      const size = p.scale * 0.085
      c.drawImage(tex.bloom, p.x - size, p.y - size, size * 2, size * 2)
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  }
}
