import type { Random, RoundPlayer } from '../types'

export type Point = { x: number; y: number }
type Body = Point & { vx: number; vy: number; r: number; mass: number }
type Contender = Body & { id: string; name: string; seat: number; steer: Point }
type Meteor = Body & { age: number }
type Simulation = { radius: number; players: Contender[]; metal: Meteor[]; winner: string | undefined }
// Controller snapshots contain only the visible arena, never steering inputs or the physics model.
export function arenaFrame({ radius, players, metal, winner }: Simulation) {
  return {
    radius,
    winner,
    players: players.map(({ id, name, seat, x, y, r }) => ({ id, name, seat, x, y, r })),
    metal: metal.map(({ x, y, r, age }) => ({ x, y, r, age })),
  }
}
export type ArenaView = ReturnType<typeof arenaFrame>

export const shrinkSeconds = 42
export const flightSeconds = 0.68
const distance = ({ x, y }: Point) => Math.hypot(x, y)
export const massFor = (strength: number) => 1 + (0.9 * Math.max(0, strength)) / (10 + Math.max(0, strength))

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
    const force = (2.4 * Math.max(0, 1 - d / 0.68)) / p.mass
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
  const players = seats.map(({ id, name, seat, stats }, i) => {
    const angle = rotation + (2 * Math.PI * i) / seats.length
    return {
      id,
      name,
      seat,
      x: Math.cos(angle) * 0.54,
      y: Math.sin(angle) * 0.54,
      vx: 0,
      vy: 0,
      steer: { x: 0, y: 0 },
      r: 0.091,
      mass: massFor(stats.strength),
    }
  })
  const view: Simulation = { radius: 1, players, metal: [], winner: undefined }
  let elapsed = 0
  function steer(id: string, vector: Point) {
    const p = view.players.find((p) => p.id === id)
    if (!p || view.winner) return
    const n = Math.max(1, distance(vector))
    p.steer = { x: vector.x / n, y: vector.y / n }
  }
  function clear() {
    for (const p of view.players) p.steer = { x: 0, y: 0 }
  }
  function target(position: Point) {
    if (view.winner || !(distance(position) <= view.radius)) return false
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
    view.players = finalists.filter((p) => distance(p) < view.radius)
    if (view.players.length <= 1)
      view.winner = (view.players[0] ?? finalists[Math.floor(random() * finalists.length)]).id
  }
  return { view, step, steer, clear, target }
}
