// The board and simulation use the same coordinates. A fixed step keeps the
// bounce path independent of how many frames the shared screen can draw.
export const WIDTH = 620,
  HEIGHT = 540,
  GOAL = HEIGHT - 50
export const STEP = 1 / 240
export function layout(count: number) {
  const pitch = WIDTH / count
  const gap = Math.min(66, pitch)
  const radius = Math.min(14, gap * 0.21)
  const pegRadius = Math.min(6, gap * 0.09)
  const columns = Math.max(count, 9)
  const pins: { x: number; y: number }[] = []
  for (let row = 0; row < 8; row++) {
    for (let i = 0; i < columns - (row % 2); i++) {
      const x = ((i + (row % 2 ? 1 : 0.5)) * WIDTH) / columns
      pins.push({ x, y: 78 + row * 52 })
    }
  }
  return { pitch, radius, pegRadius, pins, count }
}

export function launch(aim: number, roll: number, jitter: number) {
  return {
    x: Math.min(WIDTH - 18, Math.max(18, aim * WIDTH + (roll - 0.5) * 14)),
    y: 24,
    vx: (jitter - 0.5) * 115,
    vy: 0,
    age: 0,
  }
}

export function step(ball: ReturnType<typeof launch>, field: ReturnType<typeof layout>) {
  const { radius, pegRadius, pins, pitch, count } = field
  ball.age += STEP
  ball.vy = Math.min(660, ball.vy + 1150 * STEP)
  ball.x += ball.vx * STEP
  ball.y += ball.vy * STEP
  if (ball.x < radius || ball.x > WIDTH - radius) {
    ball.x = Math.min(WIDTH - radius, Math.max(radius, ball.x))
    ball.vx *= -0.68
  }
  const reach = radius + pegRadius
  for (const pin of pins) {
    const dx = ball.x - pin.x,
      dy = ball.y - pin.y
    if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue
    const dist = Math.hypot(dx, dy)
    if (dist >= reach) continue
    const nx = dist ? dx / dist : 0,
      ny = dist ? dy / dist : -1
    ball.x = pin.x + nx * reach
    ball.y = pin.y + ny * reach
    const normal = ball.vx * nx + ball.vy * ny
    if (normal >= 0) continue
    ball.vx = (ball.vx - normal * nx * 1.57) * 0.92
    ball.vy -= normal * ny * 1.57
    // Break a perfectly vertical bounce, including exact center releases.
    if (Math.abs(ball.vx) < 14) ball.vx = nx < 0 ? -54 : 54
  }
  // Safety drain if a ball is still bouncing in place after eight seconds.
  if (ball.y + radius >= GOAL || ball.age >= 8) {
    return Math.max(0, Math.min(count - 1, Math.floor(ball.x / pitch)))
  }
}
