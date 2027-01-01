// A lightly overshooting step response. One unit is the complete settling time.
export const settle = 0.59
export function spring(progress: number) {
  if (progress <= 0) return 0
  if (progress >= 1) return 1
  const t = progress * 8
  return 1 - Math.exp(-0.84 * t) * (Math.cos(0.54 * t) + (0.84 / 0.54) * Math.sin(0.54 * t))
}

// Alternate direction by changing the endpoints, so the return stroke also
// starts at rest and settles on the target.
export function sway(seconds: number, period: number) {
  const step = ((seconds % period) / period) * 4
  const keys = [0, 1, 0, -1, 0]
  const i = Math.floor(step)
  return keys[i] + (keys[i + 1] - keys[i]) * spring(step - i)
}

export const springCSS =
  'linear(' + Array.from({ length: 33 }, (_, i) => spring(i / 32).toFixed(4)).join(',') + ')'
