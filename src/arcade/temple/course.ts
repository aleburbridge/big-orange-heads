// The same seed travels with each private snapshot. Reconnecting never draws a new route.
const sections = 15
const bend = [0, 0, 0.5, 1, 1, 0.5, 0, -0.5, -1, -1, -0.5, 0]
// Give the runner space before and after the narrow deck to finish a swipe.
const route = [
  0, 0, 0.25, 0.75, 1, 1, 1, 1, 1, 1, 1, 1, 0.75, 0.25, -0.25, -0.75, -1, -1, -1, -1, -1, -0.75, 0,
]
export const finish = sections * 22
export type Course = ReturnType<typeof createCourse>

export function createCourse(seed: number) {
  function pick(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * count)
  }

  const gaps: number[] = []
  const volleys: number[] = []
  const anvils: { z: number; lane: number }[] = []
  const pits = new Set<number>()
  const streams = new Set<number>()
  const bridges = new Map<number, number>()
  const orbs: { z: number; lane: number }[] = []
  // Every third section has a clear landing zone for a falling anvil.
  // Other bends force a side lane while rolling, so a jump cannot skip both.
  const dropOffset = 1 + pick(2)
  const streamOffset = pick(2)
  for (let section = 0; section < sections; section++) {
    const start = section * 22
    volleys.push(start + (section ? 2 + pick(3) : 5))
    const gap = start + (section ? 13 + pick(3) : 13)
    gaps.push(gap)
    pits.add(gap).add(gap + 1)
    if (section && section % 2 === streamOffset) streams.add(gap).add(gap + 1)
    const side = pick(2) ? 1 : -1
    if (section % 3 === dropOffset) {
      anvils.push({ z: start + 7 + pick(2), lane: pick(3) ? 0 : -side })
    } else if (section) {
      for (let i = 5; i <= 9; i++) bridges.set(start + i, side)
    }
    if (section > 1 && section < sections - 1 && pick(2)) {
      for (let i = 17; i <= 19; i++) bridges.set(start + i, -side)
    }
    // The trail reaches its target before the bridge and stays there until
    // the far edge. The full-width jumps have room to change sides in midair.
    for (let i = 1; i <= 22; i++) {
      const z = start + i
      if (z >= finish) break
      const lane = section ? route[i] : (bend[Math.floor(i / 2)] + bend[Math.ceil(i / 2)]) / 2
      orbs.push({ z, lane: lane * side })
    }
  }
  return {
    volleys,
    gaps,
    anvils,
    orbs,
    respawn(row: number, lane: number) {
      // A narrow bridge can begin on the far bank or within two rows of it.
      // Face down its surviving lane so the first steps cannot drop us again.
      while (pits.has(row)) row++
      return { row, lane: bridges.get(row) ?? bridges.get(row + 1) ?? bridges.get(row + 2) ?? lane }
    },
    jumpAt: (row: number) => pits.has(row),
    streamAt: (row: number) => streams.has(row),
    floorAt: (row: number, lane: number) => !pits.has(row) && (bridges.get(row) ?? lane) === lane,
  }
}
