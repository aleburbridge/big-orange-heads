import type { Random } from '../types'
import { lap, radius, straightX } from './raceTrack'

// One on each diagonal, with the face of each hurdle visible from above.
const first = (straightX + (radius * Math.PI) / 4) / lap
export const fences = [first, 0.5 - first, 0.5 + first, 1 - first]
const nose = 18
export const contacts = fences.map((fence) => fence - nose / lap)

export function courseFor(copies: number, random: Random) {
  if (!copies) return { fences, contacts }
  const layout = fences.slice()
  for (let i = 0; i < copies; i++) {
    if (random() >= 0.8) continue
    // Split the longest stretch between rails, keeping the four original bends.
    let widest = 1
    for (let j = 2; j < layout.length; j++) {
      if (layout[j] - layout[j - 1] > layout[widest] - layout[widest - 1]) widest = j
    }
    layout.splice(widest, 0, (layout[widest] + layout[widest - 1]) / 2)
  }
  return { fences: layout, contacts: layout.map((fence) => fence - nose / lap) }
}

// Offset in centerline pixels. The same distance always gives the same pose,
// even when a frame is missed or a player reconnects.
export function hurdle(offset: number, action: 'jump' | 'miss' | 'smash') {
  const jump = action === 'jump' ? 25 * Math.max(0, 1 - (offset / 42) ** 2) : 0
  // The nose reaches the rail before the center of the sprite.
  const impact = action === 'smash' ? Math.max(0, Math.min(1, (offset + nose) / 44)) : 0
  return { jump, impact }
}

// Timber cut from the race's wooden frame. Split only the section that was smashed.
export function rail(
  ctx: CanvasRenderingContext2D,
  wood: HTMLImageElement,
  x: number,
  y: number,
  angle: number,
  dx: number,
  impact: number,
  still: boolean,
) {
  if (impact === 1 || (still && impact)) return
  const dy = Math.cos(angle)
  ctx.save()
  ctx.translate(x, y)
  function beam(x: number, y: number, length: number, thickness: number, rotation: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.drawImage(wood, 0, 0, wood.width, 11, -length / 2, -thickness / 2, length, thickness)
    ctx.restore()
  }
  for (const sign of [-1, 1]) {
    const t = impact
    const fly = 4 * t * (1 - t)
    ctx.save()
    ctx.translate(sign * t * 19 - 30 * Math.cos(angle) * t, -(23 + sign * 7) * fly - 19 * Math.sin(angle) * t)
    ctx.rotate(sign * t * 3.8)
    const post = sign * 17
    beam(dx * post, dy * post - 8, 19, 5, Math.PI / 2)
    const length = Math.hypot(dx, dy) * 17 + 2
    for (const height of [7, 14]) {
      beam((dx * post) / 2, (dy * post) / 2 - height, length, 4, Math.atan2(dy, dx))
    }
    ctx.restore()
    if (t) {
      // Smaller splinters spread above the heavy posts.
      beam(sign * t * 32, -14 - 32 * fly, 9, 3, t * 8 * sign)
      beam(sign * t * 21, -7 - 22 * fly, 6, 3, -t * 6 * sign)
    }
  }
  ctx.restore()
}

// Keep the fireball at the broken rail as the camera follows the horses.
// The last few frames of smoke fade out without obscuring the next lane.
export function blast(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  y: number,
  age: number,
  still: boolean,
) {
  const frame = Math.floor((age * 24) / 1000)
  const cell = sheet.height
  if (frame >= sheet.width / cell) return
  const size = still ? 88 : 144
  ctx.save()
  ctx.globalAlpha = Math.min(1, (sheet.width / cell - frame) / 8)
  ctx.drawImage(sheet, (still ? 7 : frame) * cell, 0, cell, cell, x - size / 2, y - size * 0.695, size, size)
  ctx.restore()
}
