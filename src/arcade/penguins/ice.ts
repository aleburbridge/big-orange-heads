import flow from './flow.json'

// Flow of Ice. Keep the mission coordinates in the data, convert to the
// player mesh's units and shrink the horizontal distances by one fifth.
export const playerScale = 0.72
export const genieScale = 4
export function projectileRadius(ball: { genie: boolean; weapon?: Weapon }) {
  return 0.19 * (ball.genie && !ball.weapon ? genieScale : 1)
}
export const mapScale = playerScale * 0.8
export function fromMission(x: number, y: number) {
  return { x: (x - 285.5) * mapScale, y: (81 - y) * mapScale }
}

export type Weapon = keyof typeof flow.pickups
export const pickups = (Object.keys(flow.pickups) as Weapon[]).map((weapon) => {
  const [x, y] = flow.pickups[weapon]
  return { weapon, ...fromMission(x, y) }
})
export const weaponNames = {
  bomb: 'Big Bomb',
  burst: 'Gust of Clownfishes',
  dynamite: 'Dynamite Fish',
} satisfies Record<Weapon, string>

export const coast = flow.coast.map(([x, y]) => fromMission(x, y))
export const halfWidth = Math.max(...coast.map((p) => Math.abs(p.x)))
export const halfDepth = Math.max(...coast.map((p) => Math.abs(p.y)))
export const reach = Math.max(...coast.map((p) => Math.hypot(p.x, p.y)))

// DropPoint5 faces down the length of the floe. Distribute the team along
// the opposite arc of original drop points, leaving the middle clear.
const drops = flow.spawns.map(([x, y]) => fromMission(x, y))
const drop = (n: number) => drops[n - 1]
const north = drop(5)
const south = [4, 3, 2, 1, 12, 9, 11].map(drop)
export function spawn(human: number | undefined, count: number) {
  const arc = count <= 5 ? south.slice(1, -1) : south
  const spot = (i: number) => arc[Math.round((i * (arc.length - 1)) / (count - 1))]
  if (human === undefined) {
    const centre = spot(Math.floor(count / 2))
    return { ...north, yaw: Math.atan2(centre.x - north.x, north.y - centre.y) }
  }
  const { x, y } = spot(human)
  return { x, y, yaw: Math.atan2(north.x - x, y - north.y) }
}

export function onIce(x: number, y: number) {
  let inside = false
  let a = coast[coast.length - 1]
  for (const b of coast) {
    const straddles = a.y > y !== b.y > y
    if (straddles && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) inside = !inside
    a = b
  }
  return inside
}

// A late hit can carry a player over a narrow inlet in a single tick.
// Stop at the first outgoing crossing, even if the endpoint is back on ice.
export function moveOnIce(p: { x: number; y: number }, dx: number, dy: number) {
  let exit = Infinity
  let a = coast[coast.length - 1]
  for (const b of coast) {
    const ex = b.x - a.x,
      ey = b.y - a.y
    const cross = dx * ey - dy * ex
    if (cross > 0) {
      const x = a.x - p.x,
        y = a.y - p.y
      const t = (x * ey - y * ex) / cross
      const u = (x * dy - y * dx) / cross
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) exit = Math.min(exit, t)
    }
    a = b
  }
  p.x += dx * Math.min(1, exit)
  p.y += dy * Math.min(1, exit)
  return exit === Infinity && onIce(p.x, p.y)
}
