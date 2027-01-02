// The original grid has 400-unit cells, a 40-unit swell and a quarter
// cycle between neighbours. Extend the grid to cover wider displays.
export const cell = 400 / 500
export const segments = 24
export const seaLevel = -120 / 500
export const originZ = -350 / 500

// The simulation and mesh use the same four samples, even without WebGL.
export function waveHeights(frame: number) {
  const phase = ((frame % 90) * Math.PI) / 45
  const sin = Math.sin(phase),
    cos = Math.cos(phase)
  return [-sin, -cos, sin, cos].map((v) => Math.trunc(v * 40) / 500)
}

export function surfaceHeight(x: number, z: number, heights: number[]) {
  const u = Math.max(0, Math.min(segments - 1, x / cell + segments / 2))
  const v = Math.max(0, Math.min(segments - 1, (z - originZ) / cell + segments / 2))
  // Opposite ends of the shared triangle diagonal have the same phase.
  const phase = Math.floor(u) + Math.floor(v)
  const f = (u % 1) + (v % 1)
  const edge = heights[(phase + 1) % 4]
  const corner = heights[(phase + (f <= 1 ? 0 : 2)) % 4]
  return seaLevel + edge + (corner - edge) * Math.abs(f - 1)
}
