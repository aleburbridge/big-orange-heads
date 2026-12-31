import { defaultMask, type Mask } from './selection'
import { props } from './props'
import { mask, type Facet, type Point } from './mask'

export type Finish = 'opal' | 'amber'

// Imported masks store positions once and a packed RGB value per triangle.
// Convert from Y-up to the same face coordinates used by the animated mask.
export async function loadMask(id: Mask) {
  if (id === defaultMask) return
  const { default: data }: { default: { vertices: Point[]; faces: number[][] } } = await import(
    `./models/${id}.json`
  )
  const points = data.vertices.map(([x, y, z]): Point => [x, 500 - y, z + 136])
  return data.faces.map(([a, b, c, surface]) => ({ points: [points[a], points[c], points[b]], surface }))
}

// Flat shading with a moving reflection band, like a small environment map.
function lacquer({ points, surface }: Facet, amber: boolean, phase: number) {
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
  const light = 0.48 * z - 0.46 * x - 0.53 * y
  if (typeof surface === 'number') {
    const factor = 0.71 + 0.57 * light
    const glint = 36 * Math.max(0, 0.93 * z + 0.35 * x - 0.1 * y) ** 20
    const red = (surface >> 16) * factor + glint
    const green = ((surface >> 8) & 255) * factor + glint
    const blue = (surface & 255) * factor + glint
    return `rgb(${Math.round(red)} ${Math.round(green)} ${Math.round(blue)})`
  }
  const shine = Math.pow(Math.max(0, 0.93 * z + 0.35 * x - 0.1 * y), 18)
  const rim = Math.pow(1 - z, 3)
  const gleam = 0.5 + 0.5 * Math.cos(9 * y + 4 * x + phase)
  const value = 38 + 36 * light + 15 * gleam + 30 * shine + 28 * rim
  switch (surface) {
    case 'brass': {
      const reflection = 0.5 + 0.5 * Math.sin(6 * y + 1.5 * x + phase)
      return `hsl(${31 + 12 * light + 5 * reflection} 86% ${Math.max(13, 28 + 32 * light + 32 * shine + 17 * reflection + 12 * rim)}%)`
    }
    case 'gold':
      return `hsl(${27 + 17 * light} 95% ${Math.max(19, value - 14)}%)`
    case 'band':
      return `hsl(256 55% ${value * 0.6}%)`
    case 'eye':
      return amber ? '#dffff8' : '#fffcfe'
    case 'socket':
      return amber ? '#78342e' : '#78649f'
    case 'shadow':
      return amber ? '#491c30' : '#584e73'
    case 'rim':
      return `hsl(40 98% ${48 + light * 43}%)`
    case 'stone':
      return amber
        ? `hsl(${174 + 25 * y} 98% ${40 + light * 38}%)`
        : `hsl(${210 + 140 * x + 110 * y} 95% ${62 + light * 24}%)`
    case 'lip':
    case 'shell': {
      const luminosity = value - (surface === 'lip' ? 10 : 0)
      return amber
        ? `hsl(${9 + 32 * light + 10 * gleam} 93% ${luminosity - 15 + 13 * shine}%)`
        : `hsl(${253 + 17 * x + 23 * y} 34% ${19 + 0.77 * luminosity}%)`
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
) {
  const amber = finish === 'amber'
  const phase = (seconds * Math.PI) / 4
  // Show the beak in three-quarter view even in the resting pose.
  const yaw = id === 'plague' ? 0.52 + 0.34 * Math.sin(phase) : (amber ? -0.51 : 0.44) * Math.sin(phase)
  const pitch = (amber ? 0.15 : 0.085) * Math.sin(phase * 2)
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    up = Math.sin(pitch),
    flat = Math.cos(pitch)
  function project([x, y, z]: Point): Point {
    const depth = (z - 136) * cos - x * sin
    return [x * cos + (z - 136) * sin, (y - 500) * flat - depth * up, depth * flat + (y - 500) * up]
  }

  const beat = seconds % 4
  const blink = Math.max(0, 1 - Math.abs(beat - 2.75) * 8, amber ? 1 - Math.abs(beat - 3.12) * 9 : 0)
  const smile = amber ? Math.sin(phase * 2) ** 4 : 0.35 * Math.sin(phase) ** 2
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
  if (model) {
    drawMesh(ctx, model, project, amber, phase, 1.45)
    return
  }
  drawMesh(ctx, mask(blink, smile), project, amber, phase, 3)
  ctx.globalCompositeOperation = 'lighter'
  const [noseX, noseY] = project([0, 537, 302])
  glow(noseX, noseY, amber ? 150 : 300, amber ? '#ffd47744' : '#ffdbb760')
  if (withLamp) glow(0, 431, 116, amber ? '#ff81336b' : '#ffb16894')
  for (const side of [-1, 1]) {
    const [x, y] = project([side * 174, 477, 138])
    glow(x, y, 105 * (1 - blink), amber ? '#41fff6a0' : '#ffdadbc9')
  }
  const [x, y] = project([0, 198, 241])
  glow(x, y, 95, amber ? '#4dfdff88' : '#ffefccaa')
  glow(x, y, 48, '#ffffff')
  // A moving highlight on the cut stone.
  const glint = 0.5 + 0.5 * Math.cos(phase * 3)
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? 6 : 28 + 51 * glint ** 4
    ctx.lineTo(x - 31 + radius * Math.cos((i * Math.PI) / 4), y - 32 + radius * Math.sin((i * Math.PI) / 4))
  }
  ctx.fillStyle = '#fffff5'
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
}

function drawMesh(
  ctx: CanvasRenderingContext2D,
  model: Facet[],
  project: (p: Point) => Point,
  amber: boolean,
  phase: number,
  outline: number,
) {
  const facets = model.map(({ points, surface }) => {
    const vertices = points.map(project)
    const depth = vertices.reduce((sum, v) => sum + v[2], 0) / vertices.length
    return { points: vertices, surface, depth }
  })
  facets.sort((a, b) => a.depth - b.depth)

  ctx.lineJoin = 'round'
  for (const facet of facets) {
    const color = lacquer(facet, amber, phase)
    if (!color) continue
    ctx.beginPath()
    for (const [x, y] of facet.points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = outline
    ctx.strokeStyle =
      typeof facet.surface === 'number' || facet.surface === 'brass'
        ? color
        : facet.surface === 'gold'
          ? '#ffe29f91'
          : amber
            ? '#ffd98370'
            : '#fff3ff70'
    ctx.stroke()
  }
}
export type Prop = keyof typeof props
export function paintProp(ctx: CanvasRenderingContext2D, finish: Finish, seconds: number, prop: Prop) {
  const { mesh, width, height } = props[prop]
  const phase = (seconds * Math.PI) / 4
  const yaw = (prop === 'lamp' ? 0.17 : 0.1) * Math.sin(phase)
  const pitch = (prop === 'lamp' ? 0.18 : 0.06) + 0.07 * Math.sin(phase * 2)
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
  drawMesh(ctx, mesh, project, finish === 'amber', phase, prop === 'lamp' ? 1.1 : 1.6)
}
