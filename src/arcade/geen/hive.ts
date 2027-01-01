import { across } from './physics'
import type { Point, Rect } from './types'

// The reference compares squared centre distances, in arena units.
export const snapDistanceSquared = 0.03

export function findSlot(
  slots: Point[],
  filled: number[],
  berry: Point,
  width: number,
  maxDistanceSquared = snapDistanceSquared,
) {
  let slot = -1
  let nearest = maxDistanceSquared
  for (const [i, hole] of slots.entries()) {
    if (filled.includes(i)) continue
    const dx = across(berry.x - hole.x, width)
    const dy = berry.y - hole.y
    const distance = dx * dx + dy * dy
    if (distance > nearest) continue
    nearest = distance
    slot = i
  }
  return slot
}

// The host and both displays use the same centres, including the short last row.
export function hiveSlots(hive: Rect, goal: number) {
  const rows = Math.ceil(Math.sqrt(goal * 0.6))
  const cols = Math.ceil(goal / rows)
  const step = Math.min((hive.w * 0.78) / cols, (hive.h * 0.56) / rows, 0.86)
  return Array.from({ length: goal }, (_, i) => {
    const row = Math.floor(i / cols)
    const count = Math.min(cols, goal - row * cols)
    return {
      x: hive.x + hive.w / 2 + ((i % cols) - (count - 1) / 2) * step,
      y: hive.y + 0.61 * hive.h + (row - (rows - 1) / 2) * step,
      step,
    }
  })
}
