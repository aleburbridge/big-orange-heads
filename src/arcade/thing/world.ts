import map from './boiler.json'

export type Point = { x: number; y: number }
export const start = { x: map.items[0][0] + 0.5, y: map.items[0][1] + 1 }
export const exit = { x: 8, y: 51 }
export const cards = [
  { x: 5, y: 33 },
  { x: 14, y: 33 },
  { x: 25, y: 34 },
]
export const packs = [
  { x: 9, y: 39 },
  { x: 14, y: 23 },
  { x: 32, y: 23 },
  { x: 43, y: 51 },
  { x: 19, y: 51 },
]
export const halfWidth = 0.39,
  height = 1.68
export const dt = 1 / 60
// A single chamber of the original Boiler. Keep the original tile indices.
export const ceiling = 19,
  viewWidth = 50,
  viewHeight = 34

// Coordinates are in original 50px tiles. A player's position is between the feet.
const walls = new Uint8Array(map.tiles.length)
for (const [x, y, w, h] of map.rects)
  for (let row = y; row < y + h; row++) walls.fill(1, row * 80 + x, row * 80 + x + w)
export function solid(x: number, y: number) {
  return (
    x < 1 ||
    x >= viewWidth - 1 ||
    y < ceiling + 1 ||
    y >= ceiling + viewHeight - 1 ||
    !!walls[Math.floor(y) * 80 + Math.floor(x)]
  )
}
export function clear(x: number, y: number) {
  for (let i = Math.floor(x - halfWidth); i <= Math.floor(x + halfWidth); i++)
    for (let j = Math.floor(y - height); j <= Math.floor(y - 0.001); j++) if (solid(i, j)) return false
  return true
}
export function move(p: Point & { vy: number; grounded: boolean }, speed: number, jump: boolean) {
  const x = p.x + speed * dt
  if (clear(x, p.y)) p.x = x
  if (jump && p.grounded) p.vy = -36
  p.vy = Math.min(28, p.vy + 52 * dt)
  const y = p.y + p.vy * dt
  p.grounded = false
  if (clear(p.x, y)) p.y = y
  else {
    p.grounded = p.vy > 0
    p.y = p.grounded ? Math.floor(y) : Math.floor(y - height) + 1 + height + 0.0001
    p.vy = 0
  }
}
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// Only use separated ledges outside the Genie's current firing line.
export function spawn(hero: Point, others: Point[], side: number, ax: number, ay: number) {
  let best = Infinity,
    spot: Point | undefined
  const length = Math.hypot(ax, ay)
  for (let y = ceiling + 3; y <= 51; y++)
    for (let x = 1.5; x < viewWidth - 1; x++) {
      if (!solid(x, y) || !clear(x, y)) continue
      const dx = x - hero.x,
        dy = y - hero.y,
        d = Math.hypot(dx, dy)
      if (d < 8 || (dx * ax + dy * ay > 0 && Math.abs(dx * ay - dy * ax) < 2 * length)) continue
      if (others.some((o) => distance(o, { x, y }) < 3)) continue
      const cost = Math.abs(d - 13) + (side * dx < 0 ? 6 : 0) + Math.abs(dy) * 0.35
      if (cost < best) {
        best = cost
        spot = { x, y }
      }
    }
  return spot
}
