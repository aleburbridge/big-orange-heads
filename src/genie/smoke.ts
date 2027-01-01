// A bundle of translucent strands follows a cubic Bézier curve. Each strand curls
// both along and across the curve, so the folds brighten where they overlap.
type Curve = [number, number, number, number, number, number, number, number]
const { sin, cos, PI } = Math

export function paintSmoke(
  ctx: CanvasRenderingContext2D,
  [x0, y0, x1, y1, x2, y2, x3, y3]: Curve,
  radius: number,
  seconds: number,
  part: 'point' | 'palm' | 'spout',
) {
  const phase = (seconds * PI) / 4 + (part === 'spout' ? 2.2 : part === 'palm' ? 1.7 : 0)
  const offset = part === 'spout' ? 3.4 : part === 'palm' ? -1.2 : 0.9
  const segments = 60
  const path = []
  for (let i = 0; i <= segments; i++) {
    const u = i / segments,
      v = 1 - u
    const x = x0 * v ** 3 + 3 * x1 * u * v * v + 3 * x2 * u * u * v + x3 * u ** 3
    const y = y0 * v ** 3 + 3 * y1 * u * v * v + 3 * y2 * u * u * v + y3 * u ** 3
    const tx = (x1 - x0) * v * v + 2 * (x2 - x1) * u * v + (x3 - x2) * u * u
    const ty = (y1 - y0) * v * v + 2 * (y2 - y1) * u * v + (y3 - y2) * u * u
    const length = Math.hypot(tx, ty) || 1
    const dx = tx / length,
      dy = ty / length

    // Keep the ends attached while the middle billows. The lamp starts with a narrow jet.
    const lift = sin(u * PI) ** 0.7
    const wave = u * 9.5 - 2 * phase + offset
    const ripple = u * 16 - 3 * phase + offset * 2
    const drift = lift * radius * (0.55 * sin(wave) + 0.16 * sin(ripple + 0.65 * sin(wave)))
    const width = radius * (part === 'spout' ? 0.07 + u * 0.68 + lift * 0.72 : 0.34 + 0.76 * lift + 0.35 * v)
    const curl = 12.54 * u - 3 * phase + 1.32 * offset + 0.58 * sin(ripple)
    path.push({ x: x - dy * drift, y: y + dx * drift, dx, dy, width, lift, curl, ripple })
  }

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const strands = 56
  for (let j = 0; j < strands; j++) {
    const z = (2 * j) / (strands - 1) - 1
    const p = z * 3.72
    const layer = cos(6 * p + offset) * 0.62 + 0.38 * sin(10 * p)
    const brightness = 1 - Math.abs(z) ** 1.35
    const scale = radius / 32
    const weight = Math.max(1, (4 + 2 * sin(4 * p)) * scale)
    ctx.lineWidth = weight
    ctx.strokeStyle = z < -0.35 ? '#5697f2' : z < 0.15 ? '#a578ff' : z < 0.7 ? '#bfb2ff' : '#72c8ff'
    ctx.globalAlpha = ((0.023 + 0.068 * brightness) * (0.8 + 0.2 * layer) * 8.3 * scale) / weight
    ctx.beginPath()
    const shift = 0.97 * p + sin(phase + p) * 0.46
    for (const { x, y, dx, dy, width, lift, curl, ripple } of path) {
      const roll = curl + shift
      const fold = 2 * ripple + 0.7 * p + sin(roll + p) * 1.5
      const twist = ripple + 1.6 * p + sin(roll)
      const across =
        width *
        (z * 0.7 +
          (0.19 + 0.81 * lift) *
            (0.54 * sin(roll) +
              0.25 * cos(twist) +
              0.12 * sin(fold) +
              0.059 * sin((5 * fold) / 3 + p + sin(ripple))))
      const along = width * lift * (0.54 * cos(roll) + 0.24 * sin(twist) + 0.12 * cos(fold))
      ctx.lineTo(x - dy * across + dx * along, y + dx * across + dy * along)
    }
    ctx.stroke()
  }
  ctx.restore()
}

// In the portrait the smoke canvas spans one mask width. Its anchor is the
// lamp opening, halfway across and 14/15 down, including in the wish reveal.
export function paintPlume(ctx: CanvasRenderingContext2D, seconds: number) {
  const size = ctx.canvas.width
  ctx.clearRect(0, 0, size, size)
  const step = size * 0.087
  const radius = step * 0.85
  const x = size / 2,
    y = (size * 14) / 15
  const cx = size * 0.8,
    cy = size * 0.395
  paintSmoke(
    ctx,
    [x, y, x - step * 4.1, y - step * 2.3, cx - step, cy + step * 4, cx, cy + step],
    radius * 1.25,
    seconds,
    'spout',
  )
}
