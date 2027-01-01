import type { Emit } from './events'
import type { Arena, Body, Character, Point, Rect } from './types'

// World units and seconds. See docs/geen-physics.md for the reference values.
export const hz = 60
export const workerWidth = 0.5509539
export const workerHeight = 1.180204
export const warriorWidth = 0.5214176
export const warriorHeight = 1.431715
export const queenWidth = 0.447046
export const queenHeight = 1.50197887
export const berryRadius = 0.22
export const bombRadius = 0.24
export const bombFuse = hz
export const blastRadius = 2.5
export const blastTicks = 24
const epsilon = 1e-8

export function clamp(n: number, limit: number) {
  return Math.max(-limit, Math.min(limit, n))
}

export function wrap(x: number, width: number) {
  return x - Math.floor(x / width) * width
}

// The shortest signed displacement across the two connected sides.
export function across(dx: number, width: number) {
  return dx - Math.round(dx / width) * width
}

export function pull(a: Arena, queen: Point, body: Body, range: number) {
  const dx = across(queen.x - body.x, a.width)
  const dy = queen.y - body.y
  const distance = Math.hypot(dx, dy)
  if (!distance || distance >= range) return
  const impulse = (8 * Math.exp((-3 * distance) / range)) / (hz * distance)
  body.vx += dx * impulse
  body.vy += dy * impulse
}

export function halfWidth(p: Character) {
  return ((p.genie ? queenWidth : p.winged ? warriorWidth : workerWidth) * p.size) / 2
}

export function halfHeight(p: Character) {
  return ((p.genie ? queenHeight : p.winged ? warriorHeight : workerHeight) * p.size) / 2
}

export function touches(a: Arena, p: Point, rx: number, ry: number, r: Rect) {
  return (
    Math.abs(p.y - r.y - r.h / 2) <= ry + r.h / 2 &&
    Math.abs(across(p.x - r.x - r.w / 2, a.width)) <= rx + r.w / 2
  )
}

export function clear(a: Arena, p: Point, rx: number, ry: number) {
  return (
    p.y >= ry - epsilon &&
    p.y <= a.height - ry + epsilon &&
    !a.platforms.some((r) => touches(a, p, rx - epsilon, ry - epsilon, r))
  )
}

export function supported(a: Arena, p: Point, rx: number, ry: number) {
  const bottom = p.y + ry
  return (
    bottom >= a.height - epsilon ||
    a.platforms.some(
      (r) =>
        Math.abs(bottom - r.y) < epsilon &&
        Math.abs(across(p.x - r.x - r.w / 2, a.width)) < rx + r.w / 2 - epsilon,
    )
  )
}

// Clip travel against the nearest solid face in each direction. The unwrapped
// delta also finds the correct face when the mover straddles the left seam.
export function move(a: Arena, p: Point, rx: number, ry: number, dx: number, dy: number) {
  const x = dx,
    y = dy
  if (dx)
    for (const r of a.platforms) {
      if (p.y + ry <= r.y + epsilon || p.y - ry >= r.y + r.h - epsilon) continue
      const gap = across(r.x + r.w / 2 - p.x, a.width) * Math.sign(dx) - r.w / 2 - rx
      if (gap >= -epsilon && gap < Math.abs(dx)) dx = Math.sign(dx) * Math.max(0, gap)
    }
  p.x = wrap(p.x + dx, a.width)
  dy = Math.max(ry - p.y, Math.min(dy, a.height - p.y - ry))
  if (dy)
    for (const r of a.platforms) {
      if (Math.abs(across(p.x - r.x - r.w / 2, a.width)) >= rx + r.w / 2 - epsilon) continue
      const gap = dy > 0 ? r.y - p.y - ry : p.y - ry - r.y - r.h
      if (gap >= -epsilon && gap < Math.abs(dy)) dy = Math.sign(dy) * Math.max(0, gap)
    }
  p.y += dy
  return { wall: dx !== x, vertical: dy !== y }
}

// The platform directly between a sword and its target must block the hit.
export function visible(a: Arena, from: Point, to: Point) {
  const dx = across(to.x - from.x, a.width),
    dy = to.y - from.y
  for (const r of a.platforms) {
    const x = across(r.x + r.w / 2 - from.x, a.width) - r.w / 2
    const y = r.y - from.y
    if ((!dx && (x >= 0 || x + r.w <= 0)) || (!dy && (y >= 0 || y + r.h <= 0))) continue
    const enterX = dx ? (dx > 0 ? x : x + r.w) / dx : -Infinity
    const leaveX = dx ? (dx > 0 ? x + r.w : x) / dx : Infinity
    const enterY = dy ? (dy > 0 ? y : y + r.h) / dy : -Infinity
    const leaveY = dy ? (dy > 0 ? y + r.h : y) / dy : Infinity
    if (Math.max(enterX, enterY, 0) < Math.min(leaveX, leaveY, 1)) return false
  }
  return true
}

// Return a normal pointing from a round object to a rectangular body.
export function contact(a: Arena, ball: Point, radius: number, p: Point, rx: number, ry: number) {
  const dx = across(p.x - ball.x, a.width),
    dy = p.y - ball.y
  if (Math.abs(dx) > rx + radius || Math.abs(dy) > ry + radius) return
  const x = dx - clamp(dx, rx),
    y = dy - clamp(dy, ry)
  const distance = Math.hypot(x, y)
  if (distance > radius) return
  if (distance) return { x: x / distance, y: y / distance, depth: radius - distance }
  if (rx - Math.abs(dx) <= ry - Math.abs(dy))
    return { x: Math.sign(dx) || 1, y: 0, depth: radius + rx - Math.abs(dx) }
  return { x: 0, y: Math.sign(dy) || 1, depth: radius + ry - Math.abs(dy) }
}

export function accelerateBall(a: Arena, b: Body, r: number, gravity: number, limit = 20) {
  const grounded = b.vy === 0 && supported(a, b, 0, r)
  b.vx = clamp(b.vx * (1 - (grounded ? 3 : 0.8) / hz), limit)
  b.vy = clamp(b.vy + (10 * gravity - (grounded ? 0 : 0.8 * b.vy)) / hz, limit)
  if (Math.abs(b.vx) < 0.001) b.vx = 0
}

export function clearBall(a: Arena, b: Point, r: number) {
  if (b.y < r - epsilon || b.y > a.height - r + epsilon) return false
  return !a.platforms.some((slab) => {
    const x = Math.max(0, Math.abs(across(slab.x + slab.w / 2 - b.x, a.width)) - slab.w / 2)
    const y = Math.max(0, slab.y - b.y, b.y - slab.y - slab.h)
    return x * x + y * y < (r - epsilon) ** 2
  })
}

// Sweep the centre against a rectangle expanded by the ball radius. Its
// straight faces end exactly at the original corners. A graze beyond an
// endpoint uses the radial normal of the corresponding quarter-circle.
export function sweepBall(a: Arena, b: Point, r: number, dx: number, dy: number) {
  const speed2 = dx * dx + dy * dy
  if (speed2 < epsilon * epsilon) return
  let time = 1,
    nx = 0,
    ny = 0
  function hit(t: number, x: number, y: number) {
    const approach = -(x * dx + y * dy)
    if (approach <= 1e-12 || t * approach < -epsilon || t > time) return
    time = Math.max(0, t)
    nx = x
    ny = y
  }

  function corner(x: number, y: number, sx: number, sy: number) {
    const dot = x * dx + y * dy
    if (dot <= 0) return
    const disc = dot * dot - speed2 * (x * x + y * y - r * r)
    if (disc <= 0) return
    const t = (dot - Math.sqrt(disc)) / speed2
    if (t < -epsilon || t > time) return
    const cx = t * dx - x,
      cy = t * dy - y
    if (sx * cx >= 0 && sy * cy >= 0) hit(t, cx / r, cy / r)
  }

  if (dy < 0) hit((r - b.y) / dy, 0, 1)
  if (dy > 0) hit((a.height - r - b.y) / dy, 0, -1)
  for (const slab of a.platforms) {
    const top = slab.y - b.y,
      bottom = top + slab.h
    if (top > r + Math.max(0, dy) || bottom < Math.min(0, dy) - r) continue
    // The continuous floor has no end faces at the wrap seam.
    if (slab.w >= a.width) {
      if (dy) hit((dy > 0 ? top - r : bottom + r) / dy, 0, -Math.sign(dy))
      continue
    }
    const left = across(slab.x + slab.w / 2 - b.x, a.width) - slab.w / 2,
      right = left + slab.w
    if (left > r + Math.max(0, dx) || right < Math.min(0, dx) - r) continue
    if (dx) {
      const t = (dx > 0 ? left - r : right + r) / dx
      if (t * dy >= top && t * dy <= bottom) hit(t, -Math.sign(dx), 0)
    }
    if (dy) {
      const t = (dy > 0 ? top - r : bottom + r) / dy
      if (t * dx >= left && t * dx <= right) hit(t, 0, -Math.sign(dy))
    }
    corner(left, top, -1, -1)
    corner(left, bottom, -1, 1)
    corner(right, top, 1, -1)
    corner(right, bottom, 1, 1)
  }
  b.x = wrap(b.x + time * dx, a.width)
  b.y += time * dy
  if (nx || ny) return { time, nx, ny }
}

export function moveBall(
  a: Arena,
  b: Body,
  r: number,
  dt: number,
  bounce = 0.4,
  emit?: Emit,
  limit = Infinity,
) {
  // Travel the unused part of the interval after a rebound. The bound is
  // only for degenerate contacts between several surfaces at the same point.
  for (let i = 0; i < 4 && dt > epsilon; i++) {
    const hit = sweepBall(a, b, r, b.vx * dt, b.vy * dt)
    if (!hit) return
    const { nx, ny, time } = hit
    const inward = -(b.vx * nx + b.vy * ny)
    if (inward > 4) emit?.('bounce')
    const impulse = inward * (inward < 0.5 ? 1 : 1 + bounce)
    // Pinball and stacked bounce wishes can return more energy than the impact.
    b.vx = clamp(b.vx + nx * impulse, limit)
    b.vy = clamp(b.vy + ny * impulse, limit)
    dt *= 1 - time
  }
}

// Berries exchange normal velocity. Give each one half the separation unless
// a platform prevents it, in which case its neighbour takes the remainder.
export function collide(a: Arena, b: Body, r: number, other: Body, radius: number) {
  const dx = across(other.x - b.x, a.width),
    dy = other.y - b.y
  if (Math.abs(dx) >= r + radius || Math.abs(dy) >= r + radius) return
  const d = Math.hypot(dx, dy)
  if (d >= r + radius) return
  const x = d ? dx / d : 1,
    y = d ? dy / d : 0
  const closing = (b.vx - other.vx) * x + (b.vy - other.vy) * y
  if (closing > 0) {
    b.vx -= closing * x
    b.vy -= closing * y
    other.vx += closing * x
    other.vy += closing * y
  }
  const half = (r + radius - d) / 2
  const left = sweepBall(a, b, r, -x * half, -y * half)
  const right = sweepBall(a, other, radius, x * half, y * half)
  if (left) sweepBall(a, other, radius, x * half, y * half)
  if (right) sweepBall(a, b, r, -x * half, -y * half)
}
