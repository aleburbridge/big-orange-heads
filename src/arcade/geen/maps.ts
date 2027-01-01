import { berryRadius, workerHeight } from './physics'
import type { Arena } from './types'

// Each additional seat opens two more units of horizontal space. Lay out ledges
// relative to the centre line and the floor so the jump distances stay explicit.
export function arenaFor(totalSeats: number): Arena {
  if (!Number.isInteger(totalSeats) || totalSeats < 3 || totalSeats > 8) throw Error('Expected 3–8 seats')
  const width = 1920 / 44 - 2 * (8 - totalSeats)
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
      ground(-12, -5, 0, 5, 12)
      ledge(0, 2.8, 5, 0, true)
      pair(15, 2.8, 3.8, 1)
      pair(9.6, 5.6, 4.6, 1)
      pair(5, 8.4, 2.6, 2)
      pair(9.8, 11.2, 4.6, 0, true)
      pair(15, 14, 3)
      return hive('Glacial Keep', 8.4, 5)
    case 5:
      // Descend the roof line or spring straight up to a low hive.
      ground(-14, -6, 6, 14)
      pair(10, 2.9, 6, 2)
      pair(15.4, 5.8, 3.6, 0, true)
      pair(9.7, 8.7, 5.4, 2)
      pair(4.2, 11.6, 3, 0, true)
      pair(15.6, 11.6, 3.6, 1)
      ledge(0, 14.5, 3, 2)
      return hive('The Ruins', 3, 6)
    case 6:
      // A low inner arch and a pair of taller outer arches.
      ground(-17, -10, -2, 2, 10, 17)
      pair(6.5, 2.9, 4.8, 2)
      pair(12.3, 5.8, 4, 0, true)
      pair(17.5, 8.7, 3.2, 2)
      pair(7, 8.7, 4.4, 1)
      pair(12.6, 11.6, 4, 0, true)
      pair(7, 14.5, 4.4, 1)
      ledge(0, 17.4, 6.2, 0, true)
      ground(0)
      return hive('Amber Arches', 5.8, 6)
    case 7:
      // Shallow outer shelves bridge two long banks and a central trench.
      ground(-18, -12, -5, 5, 12, 18)
      pair(13.4, 3, 7, 2)
      pair(6.7, 6, 4, 2)
      pair(18.9, 6, 2.6, 1)
      pair(12.8, 9, 5.4, 0, true)
      pair(6.6, 12, 3.8, 0, true)
      pair(18.5, 12, 3.4, 0, true)
      pair(12.6, 15, 5, 2)
      ledge(0, 15, 6, 2)
      return hive('The Reef', 6, 6)
    default:
      // A full ring above the hive, with two routes up from each end.
      ground(-19, -12, -6, 6, 12, 19)
      ledge(0, 2.8, 6, 0, true)
      pair(12.5, 2.8, 6, 2)
      pair(6.7, 5.6, 3.4, 0, true)
      pair(18.6, 5.6, 4, 1)
      pair(12.4, 8.4, 5.4, 0, true)
      pair(6.4, 11.2, 3.6, 1)
      pair(18.8, 11.2, 3.8, 0, true)
      pair(12.7, 14, 5.4, 2)
      pair(6.6, 16.8, 4.6, 2)
      ledge(0, 19.6, 6, 2)
      return hive('Orbit', 8.4, 6)
  }
}
