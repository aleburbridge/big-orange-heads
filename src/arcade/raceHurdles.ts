// Fractions of the course. Rendering is a pure function of race distance,
// so reconnects and dropped frames cannot repeat impacts or change pace.
export const fences = [0.21, 0.42, 0.63, 0.81]

export function hurdle(offset: number, genie: boolean) {
  const jump = genie ? 0 : 25 * Math.max(0, 1 - (offset / 0.042) ** 2)
  // The nose reaches the rail before the center of the sprite.
  const impact = genie ? Math.max(0, Math.min(1, (offset + 0.021) / 0.054)) : 0
  return { offset, jump, impact }
}

// Timber cut from the race's wooden frame. Split only the Genie's section.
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
