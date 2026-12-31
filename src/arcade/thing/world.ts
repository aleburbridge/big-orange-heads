import map from './boiler.json'

export type Point = { x: number; y: number }
export const start = { x: map.items[0][0] + 0.5, y: map.items[0][1] + 1 }
export const exit = { x: 8, y: 75 }
export const cards = [
  { x: 5, y: 33 },
  { x: 14, y: 33 },
  { x: 25, y: 34 },
]
export const packs = map.items.slice(1).map(([x, y]) => ({ x: x + 0.5, y: y + 1 }))
export const halfWidth = 0.39,
  height = 1.68
export const dt = 1 / 60
export const viewWidth = 30,
  viewHeight = 18

// Coordinates are in original 50px tiles. A player's position is between the feet.
const walls = new Uint8Array(map.tiles.length)
for (const [x, y, w, h] of map.rects)
  for (let row = y; row < y + h; row++) walls.fill(1, row * 80 + x, row * 80 + x + w)
export function solid(x: number, y: number) {
  return x < 0 || x >= 80 || y < 0 || y >= 79 || !!walls[Math.floor(y) * 80 + Math.floor(x)]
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

// Rank free positions at either visible edge. At a wall, use a visible ledge
// above/below the player rather than placing a zombie inside the wall.
export function spawn(hero: Point, others: Point[], side: number) {
  let best = Infinity,
    spot: Point | undefined
  for (let y = Math.max(3, Math.ceil(hero.y - 7)); y <= Math.min(75, hero.y + 7); y++)
    for (let x = Math.floor(hero.x) - 13.5; x <= hero.x + 14; x++) {
      const dx = x - hero.x,
        dy = y - hero.y
      if (Math.hypot(dx, dy) < 5 || !clear(x, y)) continue
      const cost =
        (dx * side < 0 ? 16 : 0) +
        Math.abs(Math.abs(dx) - 12.8) +
        Math.abs(dy) * 0.65 +
        (solid(x, y) ? 0 : 3) +
        (others.some((o) => distance(o, { x, y }) < 1.8) ? 6 : 0)
      if (cost < best) {
        best = cost
        spot = { x, y }
      }
    }
  return spot
}
