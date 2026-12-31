// The same seed travels with each private snapshot. Reconnecting never draws a new route.
const sections = 15
const bend = [0, 0, 0.5, 1, 1, 0.5, 0, -0.5, -1, -1, -0.5, 0]
export const finish = sections * 22
export type Course = ReturnType<typeof createCourse>

export function createCourse(seed: number) {
  function pick(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * count)
  }

  const gaps: number[] = []
  const volleys: number[] = []
  const pits = new Set<number>()
  const edges = new Map<number, number>()
  const orbs: { z: number; lane: number }[] = []
  // Alternate high arrows and two-row jumps. Jitter within each section, leaving
  // at least nine blocks between actions after the slower opening stretch.
  for (let section = 0; section < sections; section++) {
    const start = section * 22
    volleys.push(start + (section ? 2 + pick(3) : 5))
    const gap = start + (section ? 13 + pick(3) : 13)
    gaps.push(gap)
    pits.add(gap).add(gap + 1)
    // The center lane always provides a way through both narrow bridges.
    const side = pick(2) ? 1 : -1
    for (let i = 5; i <= 9; i++) edges.set(start + i, side)
    for (let i = 17; i <= 20 && start + i < finish - 4; i++) edges.set(start + i, -side)
    // Each bend spans multiple pickups. Return to center before changing sides.
    for (let i = 1; i <= 22; i++) {
      const z = start + i
      if (z >= finish) break
      const lane = ((bend[Math.floor(i / 2)] + bend[Math.ceil(i / 2)]) / 2) * side
      orbs.push({ z, lane })
    }
  }
  return {
    volleys,
    gaps,
    orbs,
    floorAt: (row: number, lane: number) => !pits.has(row) && edges.get(row) !== -lane,
  }
}
