import type { Random, RoundPlayer } from '../types'
import { surfaceHeight, waveHeights } from './waves'

export type Point = { x: number; y: number }
type Body = Point & { vx: number; vy: number; r: number; mass: number }
type Contender = Body & { face?: RoundPlayer['face']; id: string; name: string; seat: number; steer: Point }
type Meteor = Body & { age: number }
type Simulation = {
  radius: number
  players: Contender[]
  metal: Meteor[]
  falls: Fall[]
  winner: string | undefined
}
// Controller snapshots contain only the visible arena, never steering inputs or the physics model.
export function arenaFrame({ radius, players, metal, falls, winner }: Simulation) {
  return {
    radius,
    falls,
    winner,
    players: players.map(({ id, name, seat, face, x, y, r }) => ({
      id,
      name,
      seat,
      ...(face && { face }),
      x,
      y,
      r,
    })),
    metal: metal.map(({ x, y, r, age }) => ({ x, y, r, age })),
  }
}
export type ArenaView = ReturnType<typeof arenaFrame>

export const hz = 240
export const shrinkSeconds = 42
export const flightSeconds = 0.68
export const rescueSeconds = 3.6
const distance = ({ x, y }: Point) => Math.hypot(x, y)

export type Fall = ReturnType<typeof startFall>
export const drop = (t: number) => 0.55 * t + 0.5 * 5.6 * t * t

function startFall({ seat, x, y, r, vx, vy }: Contender, start: number) {
  // Carry momentum over the rim, with enough outward speed to clear the island.
  const d = Math.hypot(x, y) || 1
  const push = Math.max(0, 0.75 - (vx * x + vy * y) / d)
  vx += (push * x) / d
  vy += (push * y) / d
  // Find the first simulation tick where the rider's feet reach the moving water.
  for (let tick = Math.round(start * hz); ; tick++) {
    const splash = tick / hz
    const t = splash - start
    const heights = waveHeights(Math.floor(splash * 60))
    if (2 * r - drop(t) <= surfaceHeight(x + vx * t, y + vy * t, heights))
      return { seat, x, y, r, vx, vy, start, splash }
  }
}

// Separate overlaps in inverse proportion to mass, then exchange normal momentum.
function collide(a: Body, b: Body) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy)
  const overlap = a.r + b.r - d
  if (overlap <= 0) return
  const x = d ? dx / d : 1,
    y = d ? dy / d : 0
  const impulse = Math.max(0, (a.vx - b.vx) * x + (a.vy - b.vy) * y) * 1.88
  const share = b.mass / (a.mass + b.mass)
  a.x -= x * overlap * share
  a.y -= y * overlap * share
  b.x += x * overlap * (1 - share)
  b.y += y * overlap * (1 - share)
  a.vx -= x * impulse * share
  a.vy -= y * impulse * share
  b.vx += x * impulse * (1 - share)
  b.vy += y * impulse * (1 - share)
}

function impact(ball: Meteor, players: Contender[]) {
  for (const p of players) {
    const dx = p.x - ball.x,
      dy = p.y - ball.y,
      d = Math.hypot(dx, dy)
    const force = (1.2 * Math.max(0, 1 - d / 0.68)) / p.mass
    p.vx += force * (d ? dx / d : 1)
    p.vy += force * (d ? dy / d : 0)
  }
}

export function createArena(roster: readonly RoundPlayer[], genie: string, random: Random) {
  const seats = roster.map((p, i) => ({ ...p, seat: i + 1 })).filter((p) => p.id !== genie)
  // Randomize positions and collision order independently of join order.
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[seats[i], seats[j]] = [seats[j], seats[i]]
  }
  const rotation = random() * 2 * Math.PI
  const players = seats.map(({ id, name, seat, face }, i) => {
    const angle = rotation + (2 * Math.PI * i) / seats.length
    return {
      id,
      name,
      seat,
      face,
      x: Math.cos(angle) * 0.54,
      y: Math.sin(angle) * 0.54,
      vx: 0,
      vy: 0,
      steer: { x: 0, y: 0 },
      r: 0.091,
      mass: 1,
    }
  })
  const view: Simulation = { radius: 1, players, metal: [], falls: [], winner: undefined }
  let elapsed = 0
  let survivor: string | undefined
  function steer(id: string, vector: Point) {
    const p = view.players.find((p) => p.id === id)
    if (!p || survivor) return
    const n = Math.max(1, distance(vector))
    p.steer = { x: vector.x / n, y: vector.y / n }
  }
  function clear() {
    for (const p of view.players) p.steer = { x: 0, y: 0 }
  }
  function target(position: Point) {
    if (survivor || !(distance(position) <= view.radius)) return false
    const angle = random() * 2 * Math.PI
    view.metal.push({
      ...position,
      vx: Math.cos(angle) * 0.55,
      vy: Math.sin(angle) * 0.55,
      r: 0.136,
      mass: 2.5,
      age: 0,
    })
    return true
  }
  function step(dt: number) {
    if (view.winner) return
    elapsed += dt
    if (survivor) {
      const time = Math.round(elapsed * hz) / hz
      if (view.falls.every((f) => f.splash <= time)) view.winner = survivor
      return
    }
    view.radius = Math.max(0, 1 - elapsed / shrinkSeconds)
    const bodies: Body[] = [...view.players]
    for (const p of view.players) {
      p.vx += (p.steer.x * 2.1 - p.vx * 1.55) * dt
      p.vy += (p.steer.y * 2.1 - p.vy * 1.55) * dt
    }
    for (const b of view.metal) {
      b.age += dt
      if (b.age < flightSeconds) continue
      if (b.age - dt < flightSeconds) impact(b, view.players)
      bodies.push(b)
    }
    for (const b of bodies) {
      b.x += b.vx * dt
      b.y += b.vy * dt
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) collide(bodies[i], bodies[j])
    view.metal = view.metal.filter((b) => b.age < flightSeconds || distance(b) < view.radius)
    const finalists = view.players
    view.falls = view.falls.filter((f) => elapsed - f.start <= rescueSeconds)
    view.players = finalists.filter((p) => {
      if (distance(p) < view.radius) return true
      view.falls.push(startFall(p, elapsed))
      return false
    })
    // Lock the result at the rim, then run only the falls until the last splash.
    if (view.players.length <= 1)
      survivor = (view.players[0] ?? finalists[Math.floor(random() * finalists.length)]).id
  }
  return { view, step, steer, clear, target }
}
