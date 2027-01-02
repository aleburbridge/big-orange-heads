import { berryRadius, workerHeight } from './physics'
import type { Arena } from './types'

// Reduce each layout's original area by six percentage points per extra Worker.
// Only the field scales. Ledges, spawns and jump gaps are placed in world units.
export function arenaFor(totalSeats: number): Arena {
  if (!Number.isInteger(totalSeats) || totalSeats < 3 || totalSeats > 8) throw Error('Expected 3–8 seats')
  const originalWidth = 1920 / 44 - 2 * (8 - totalSeats)
  const width = originalWidth * Math.sqrt(1 - 0.06 * (totalSeats - 3))
  const height = (width * 9) / 16
  const centre = width / 2
  const floor = height - 1.36
  const platforms = [{ x: 0, y: floor, w: width, h: 1.36 }]
  const workers: Arena['workers'] = []
  const berries: Arena['berries'] = []

  // Berries sit a little apart, with room on either side for a running jump.
  function ledge(offset: number, rise: number, w: number, fruit = 0, spawn = false) {
    const x = centre + offset,
      y = floor - rise
    platforms.push({ x: x - w / 2, y, w, h: 0.68 })
    if (spawn) workers.push({ x, y: y - workerHeight / 2 })
    for (let i = 0; i < fruit; i++) berries.push({ x: x + (i - (fruit - 1) / 2) * 1.1, y: y - berryRadius })
  }
  function pair(offset: number, rise: number, w: number, fruit = 0, spawn = false) {
    ledge(-offset, rise, w, fruit, spawn)
    ledge(offset, rise, w, fruit, spawn)
  }
  function ground(...offsets: number[]) {
    for (const offset of offsets) berries.push({ x: centre + offset, y: floor - berryRadius })
  }
  function hive(name: string, rise: number, w: number): Arena {
    ledge(0, rise, w)
    return {
      name,
      width,
      height,
      platforms,
      workers,
      berries,
      hive: { x: centre - 2.2, y: floor - rise - 3.27, w: 4.4, h: 3.27 },
      queen: { x: centre, y: floor - rise - 4.1 },
    }
  }

  switch (totalSeats) {
    case 3:
      // Two short switchbacks. The top branches overlook each approach.
      ground(-6, 6)
      pair(12.6, 2.8, 4.6, 1)
      pair(6.9, 5.6, 4.6, 1)
      pair(12.5, 8.4, 5, 0, true)
      pair(6.7, 11.2, 3.8, 2)
      return hive('Canopy', 5.8, 5.4)
    case 4:
      // A high keep with a shared starting perch directly underneath.
      ground(-11.5, -4.8, 0, 4.8, 11.5)
      ledge(0, 2.8, 4.8, 0, true)
      pair(14.5, 2.8, 3.8, 1)
      pair(9.3, 5.6, 4.4, 1)
      pair(4.9, 8.4, 2.6, 2)
      pair(9.5, 11.2, 4.4, 0, true)
      pair(14.6, 14, 3)
      return hive('Glacial Keep', 8.4, 5)
    case 5:
      // Descend the roof line or spring straight up to a low hive.
      ground(-13.5, -5.5, 5.5, 13.5)
      pair(9.4, 2.9, 5.4, 2)
      pair(14.6, 5.8, 3.6, 0, true)
      pair(9.1, 8.7, 5, 2)
      pair(4.1, 11.6, 3, 0, true)
      pair(14.7, 11.6, 3.6, 1)
      ledge(0, 14.5, 3, 2)
      return hive('The Ruins', 3, 6)
    case 6:
      // A low inner arch and a pair of taller outer arches.
      ground(-15.4, -9, -2, 0, 2, 9, 15.4)
      pair(6.1, 2.7, 4.2, 2)
      pair(11.3, 5.4, 3.8, 0, true)
      pair(15.6, 8.1, 3, 2)
      pair(6.4, 8.1, 4, 1)
      pair(11.5, 10.8, 3.8, 0, true)
      pair(6.4, 13.5, 4, 1)
      ledge(0, 16.2, 5.8, 0, true)
      return hive('Amber Arches', 5.4, 5.6)
    case 7:
      // Shallow outer shelves bridge two long banks and a central trench.
      ground(-16, -10, -4.5, 4.5, 10, 16)
      pair(11.6, 3, 6, 2)
      pair(5.9, 6, 3.6, 2)
      pair(16.5, 6, 2.4, 1)
      pair(11.2, 9, 4.6, 0, true)
      pair(5.9, 12, 3.4, 0, true)
      pair(16, 12, 3, 0, true)
      pair(11, 15, 4.4, 2)
      ledge(0, 15, 5.6, 2)
      return hive('The Reef', 6, 5.6)
    default:
      // The outer columns spiral toward the two high shelves above the hive.
      ground(-16, -10, -5, -1, 1, 5, 10, 16)
      ledge(0, 2.9, 5.2, 0, true)
      pair(10.8, 2.9, 5, 2)
      pair(5.8, 5.8, 3, 0, true)
      pair(15.8, 5.8, 3.4, 1)
      pair(10.6, 8.7, 4.6, 0, true)
      pair(5.6, 11.6, 3.2, 1)
      pair(15.9, 11.6, 3.2, 0, true)
      pair(10.9, 14.5, 4.6, 2)
      pair(5.8, 17.2, 4, 2)
      return hive('Orbit', 8.7, 5.2)
  }
}
