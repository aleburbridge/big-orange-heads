import { drama } from './drama'
import { spring, sway, settle } from './spring'
import { defaultMask, type Mask, type Mood } from './selection'
import { props, handMesh } from './props'
import gems from './pieces/gems.json'
import { facets, mask, type Facet, type Point } from './mask'

// Normalized direction from the center of the mask, positive right and up.
export type Look = { x: number; y: number }
export type Finish = 'opal' | 'amber'

export async function loadMask(id: Mask) {
  if (id === defaultMask || id === 'drama') return
  const { default: data } = await import(`./models/${id}.json`)
  return facets(data)
}

// Each mount uses the same cut and setting, fitted to its forehead in Blender.
const jewels = new Map(
  Object.entries(gems).map(([id, gem]) => [
    id,
    { mesh: facets(gem), center: gem.center as Point, scale: gem.scale },
  ]),
)

// Flat shading with a moving reflection band, like a small environment map.
function lacquer({ points, surface }: Facet, amber: boolean, phase: number, bejeweled: boolean) {
  let x = 0,
    y = 0,
    z = 0
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length]
    x += (a[1] - b[1]) * (a[2] + b[2])
    y += (a[2] - b[2]) * (a[0] + b[0])
    z += (a[0] - b[0]) * (a[1] + b[1])
  }
  if (z <= 0) return
  const k = 1 / (Math.hypot(x, y, z) || 1)
  x *= k
  y *= k
  z *= k
  // A small, stepped environment reflection like the one on Polygon Falcon.
  // The upper hemisphere picks up a pale pink sky, the underside deep plum.
  const sky = Math.round(16 * (-y - 0.22 * x + 0.08 * Math.sin(phase))) / 16
  const light = bejeweled ? 0.48 * z - 0.46 * x - 0.53 * y : 0.47 * z - 0.48 * x - 0.62 * y
  const crown = Math.min(1, Math.max(0, (sky - 0.28) * 1.7)) ** 2
  const shine = bejeweled
    ? Math.max(0, 0.93 * z + 0.35 * x - 0.1 * y) ** 18
    : Math.max(0, 0.88 * z + 0.35 * x - 0.32 * y) ** 16
  const rim = (1 - z) ** 3
  const reflection = 0.78 * crown + 0.69 * shine + 0.31 * rim
  function metal(rgb: number) {
    const factor = 0.58 + 0.72 * light
    const red = (rgb >> 16) * factor + reflection * 178
    const green = ((rgb >> 8) & 255) * factor + reflection * 127
    const blue = (rgb & 255) * factor + reflection * 204 + 15
    return `rgb(${Math.round(red)} ${Math.round(green)} ${Math.round(blue)})`
  }
  if (typeof surface === 'number') return metal(surface)
  const gleam = 0.5 + 0.5 * Math.cos(9 * y + 4 * x + phase)
  const value = 38 + 36 * light + 15 * gleam + 30 * shine + 28 * rim
  switch (surface) {
    case 'porcelain':
      return metal(0xebc8dc)
    case 'crystal':
      return amber
        ? `hsl(${171 + 28 * y} 82% ${42 + light * 42 + 19 * gleam}%)`
        : `hsl(${241 + 31 * x} 84% ${52 + light * 34 + 16 * gleam}%)`
    case 'brass': {
      const reflection = 0.5 + 0.5 * Math.sin(6 * y + 1.5 * x + phase)
      return `hsl(${31 + 12 * light + 5 * reflection} 86% ${Math.max(13, 28 + 32 * light + 32 * shine + 17 * reflection + 12 * rim)}%)`
    }
    case 'gold':
      return `hsl(${27 + 17 * light} 95% ${Math.max(19, value - 14)}%)`
    case 'band':
      return metal(0x6e1759)
    case 'eye':
      return amber ? '#dffff8' : '#fffcfe'
    case 'socket':
      return amber ? '#78342e' : '#78649f'
    case 'shadow':
      return amber ? '#491c30' : '#584e73'
    case 'rim':
      return `hsl(40 98% ${48 + light * 43}%)`
    case 'jewel':
    case 'stone':
      return amber
        ? `hsl(${174 + 25 * y} 98% ${40 + light * 38}%)`
        : `hsl(${210 + 140 * x + 110 * y} 95% ${62 + light * 24}%)`
    case 'shell':
    case 'lip':
    case 'opal': {
      const luminosity = value - (surface === 'lip' ? 10 : 0)
      return amber
        ? `hsl(${9 + 32 * light + 10 * gleam} 93% ${luminosity - 15 + 13 * shine}%)`
        : bejeweled
          ? `hsl(${253 + 17 * x + 23 * y} 34% ${19 + 0.77 * luminosity}%)`
          : metal(0xad318b)
    }
  }
}

// Only the front of the shell is present. Project its facets back to front
// into a transparent canvas so phones don't need another WebGL context.
export function paint(
  ctx: CanvasRenderingContext2D,
  finish: Finish,
  seconds: number,
  withLamp = true,
  model?: Facet[],
  id: Mask = defaultMask,
  mood: Mood = 'preview',
  motion: 'auto' | 'still' | Look = 'auto',
) {
  const amber = finish === 'amber'
  const still = motion === 'still'
  const look = typeof motion === 'object' ? motion : undefined
  const turn = look?.x ?? sway(seconds, 8)
  const phase = Math.PI * turn
  // Without a mouse target, show the beak in three-quarter view.
  const yaw = look ? 0.55 * turn : id === 'plague' ? 0.52 + 0.34 * turn : (amber ? -0.51 : 0.44) * turn
  const pitch = look ? 0.32 * look.y : (amber ? 0.15 : 0.085) * sway(seconds, 4)
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    up = Math.sin(pitch),
    flat = Math.cos(pitch)
  function project([x, y, z]: Point): Point {
    const depth = (z - 136) * cos - x * sin
    return [x * cos + (z - 136) * sin, (y - 500) * flat - depth * up, depth * flat + (y - 500) * up]
  }

  const beat = seconds % 4
  const blinkAt = (start: number) => spring((beat - start) / 0.14) - spring((beat - start - 0.14) / 0.2)
  const blink = Math.min(0.999, Math.max(0, blinkAt(2.6), amber ? blinkAt(3) : 0))
  const smile = (amber ? 1 : 0.35) * Math.abs(look ? turn : sway(seconds, amber ? 4 : 8))
  const { width, height } = ctx.canvas
  ctx.setTransform(width / 900, 0, 0, height / 1060, width / 2, height / 2)
  ctx.clearRect(-450, -530, 900, 1060)
  function glow(x: number, y: number, r: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'transparent')
    ctx.fillStyle = gradient
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  if (withLamp) {
    glow(0, 0, 440, amber ? '#ff9b3199' : '#bf94ffbb')
  }
  const edges = { width: 3, color: amber ? '#ffd98370' : '#fff3ff70' }
  if (id === 'drama') {
    const t = seconds % 8
    const target = mood === 'tragedy' ? 1 : 0
    const sorrow = still
      ? target
      : mood === 'preview'
        ? spring((t - 2) / settle) - spring((t - 6) / settle)
        : 0.5 + (target - 0.5) * spring(seconds / settle)
    drawMesh(ctx, drama(sorrow), project, amber, phase, edges)
  } else if (model) {
    drawMesh(ctx, model, project, amber, phase, edges)
  } else {
    drawMesh(ctx, mask(blink, smile), project, amber, phase, edges, true)
    ctx.globalCompositeOperation = 'lighter'
    const [noseX, noseY] = project([0, 537, 302])
    glow(noseX, noseY, amber ? 150 : 300, amber ? '#ffd47744' : '#ffdbb760')
    if (withLamp) glow(0, 431, 116, amber ? '#ff81336b' : '#ffb16894')
    for (const side of [-1, 1]) {
      const [x, y] = project([side * 174, 477, 138])
      glow(x, y, 105 * (1 - blink), amber ? '#41fff6a0' : '#ffdadbc9')
    }
  }
  const mount = model || id === 'drama' ? jewels.get(id) : undefined
  if (mount) drawMesh(ctx, mount.mesh, project, amber, phase, edges)
  ctx.globalCompositeOperation = 'lighter'
  const [x, y] = project(mount?.center ?? [0, 198, 241])
  const scale = mount?.scale ?? 1
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  glow(0, 0, 95, amber ? '#4dfdff88' : '#ffefccaa')
  glow(0, 0, 48, '#ffffff')
  // A moving highlight on the cut stone.
  const glint = 0.5 + 0.5 * (look ? turn : sway(seconds + 2 / 3, 8 / 3))
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? 6 : 28 + 51 * glint ** 4
    ctx.lineTo(-31 + radius * Math.cos((i * Math.PI) / 4), -32 + radius * Math.sin((i * Math.PI) / 4))
  }
  ctx.fillStyle = '#fffff5'
  ctx.fill()
  ctx.restore()
  ctx.globalCompositeOperation = 'source-over'
}

function drawMesh(
  ctx: CanvasRenderingContext2D,
  model: Facet[],
  project: (p: Point) => Point,
  amber: boolean,
  phase: number,
  edges: { width: number; color?: string },
  bejeweled = false,
) {
  const facets = model.map(({ points, surface }) => {
    const vertices = points.map(project)
    const depth = vertices.reduce((sum, v) => sum + v[2], 0) / vertices.length
    return { points: vertices, surface, depth }
  })
  facets.sort((a, b) => a.depth - b.depth)

  ctx.lineJoin = 'round'
  for (const facet of facets) {
    const color = lacquer(facet, amber, phase, bejeweled)
    if (!color) continue
    ctx.beginPath()
    for (const [x, y] of facet.points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = edges.width
    ctx.strokeStyle = edges.color ?? color
    ctx.stroke()
  }
}
export type Prop = keyof typeof props
export function paintProp(
  ctx: CanvasRenderingContext2D,
  finish: Finish,
  seconds: number,
  prop: Prop,
  id?: Mask,
) {
  const { mesh, width, height } = props[prop]
  const turn = sway(seconds, 8)
  const phase = Math.PI * turn
  const yaw = (prop === 'lamp' ? 0.17 : 0.1) * turn
  const pitch = (prop === 'lamp' ? 0.18 : 0.06) + 0.07 * sway(seconds, 4)
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    up = Math.sin(pitch),
    flat = Math.cos(pitch)
  const cx = width / 2,
    cy = height / 2
  function project([x, y, z]: Point): Point {
    const depth = z * cos - (x - cx) * sin
    return [(x - cx) * cos + z * sin + cx, (y - cy) * flat + depth * up + cy, depth * flat - (y - cy) * up]
  }
  ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (prop === 'prisms') {
    // Pivot around the spout so the bottom point stays fixed.
    const dx = 0.06 * sway(seconds, 4),
      dy = 0.05 * sway(seconds, 8 / 3)
    const drift = ([x, y, z]: Point): Point => {
      const offset = y - 280
      return [x + offset * dx + z * sin, y + offset * dy, z * cos - (x - cx) * sin]
    }
    drawMesh(ctx, mesh, drift, finish === 'amber', phase, { width: 0.8 })
    return
  }
  const hand = prop !== 'lamp' && id !== undefined
  drawMesh(
    ctx,
    hand ? handMesh(prop, id) : mesh,
    project,
    finish === 'amber',
    phase,
    prop === 'lamp' ? { width: 1.5, color: '#fff2bd85' } : { width: 1.6 },
    hand && id === defaultMask,
  )
}

// Instance the large crystal at the base of the Blender spray along each arm.
// Its first ten facets share two tips. Use the tip axis as the local X axis.
const crystal = props.prisms.mesh.slice(0, 10)
const [ax, ay] = crystal[0].points[1]
const [bx, by] = crystal[1].points[1]
const axis = Math.atan2(by - ay, bx - ax)
const span = Math.hypot(bx - ax, by - ay)
const fleck = crystal.map(({ points }): Facet => ({ points, surface: 'gold' }))

function paintDiamond(
  ctx: CanvasRenderingContext2D,
  amber: boolean,
  phase: number,
  x: number,
  y: number,
  angle: number,
  length: number,
  gold: boolean,
) {
  const scale = length / span
  const cos = scale * Math.cos(angle - axis)
  const sin = scale * Math.sin(angle - axis)
  function project([u, v, z]: Point): Point {
    u -= (ax + bx) / 2
    v -= (ay + by) / 2
    return [x + u * cos - v * sin, y + u * sin + v * cos, z * scale]
  }
  drawMesh(ctx, gold ? fleck : crystal, project, amber, phase, { width: 0.45 })
}

// Alternate large stones with smaller cuts so their tips have room to swing.
const jewelSizes = [1.05, 0.62, 1.55, 0.5, 1.16, 0.76, 1.38, 0.56]

// Sample by distance so longer reaches add diamonds without stretching the facets.
export function paintTrail(
  ctx: CanvasRenderingContext2D,
  path: SVGPathElement,
  step: number,
  amber: boolean,
  seconds: number,
) {
  const length = path.getTotalLength()
  const turn = Math.PI * sway(seconds, 4)
  for (let i = 0, d = step * 0.42; d < length; i++, d += step) {
    const p = path.getPointAtLength(d)
    const q = path.getPointAtLength(Math.min(length, d + 1))
    const angle = Math.atan2(q.y - p.y, q.x - p.x)
    const phase = turn + i * 2.4
    // Send the wave from the mask toward the cuff, fading it at both ends.
    const lift = Math.sin((Math.PI * d) / length)
    const wave = (Math.PI * seconds) / 1.4 + i * 0.64
    const rock = sway(seconds + i * 0.37, 3.2)
    const size = step * jewelSizes[i % jewelSizes.length] * (1 + 0.12 * rock)
    const ripple = step * lift * (0.86 * Math.sin(wave) + 0.22 * rock)
    const nx = -Math.sin(angle)
    const ny = Math.cos(angle)
    paintDiamond(
      ctx,
      amber,
      phase,
      p.x + nx * ripple,
      p.y + ny * ripple,
      angle + 0.44 * Math.cos(wave) * lift + 0.38 * rock,
      size,
      false,
    )
    // The little stones drift on opposite sides of the larger ones.
    const spin = Math.PI * seconds + i * 2.4
    const drift = step * lift * 0.48 * Math.cos(spin)
    const offset = ripple + step * (i % 2 ? 1 : -1) * (0.7 + 0.53 * lift * Math.sin(spin))
    paintDiamond(
      ctx,
      amber,
      phase,
      p.x + nx * offset + ny * drift,
      p.y + ny * offset - nx * drift,
      angle + 0.65 + 0.8 * Math.sin(spin),
      step * (0.42 + 0.18 * Math.cos(phase)),
      i % 3 === 1,
    )
  }
}
