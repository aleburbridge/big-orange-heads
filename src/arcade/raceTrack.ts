import type { Runner } from './raceField'

// The home straight runs left. The other half of the lap is its point reflection.
// All dimensions are in the cartridge's 256 × 224 screen pixels.
export const straightX = 384
export const straightY = 128
export const radius = 304
export const railOffset = 82
export const lanes = [-54, -18, 18, 54]
const quarter = (Math.PI * radius) / 2
const halfLap = 2 * (straightX + straightY + quarter)
export const lap = 2 * halfLap
const clamp = (t: number) => Math.max(0, Math.min(1, t))

// Measure along the centerline, then move out along its normal. This keeps
// lane order through every turn and gives a hurdle one continuous cross-section.
export function trackPoint(progress: number, side: number) {
  const back = progress >= 0.5
  const sign = back ? -1 : 1
  const d = progress * lap - (back ? halfLap : 0)
  const turn = d - straightX
  const a = ((clamp(turn / quarter) + clamp((turn - quarter - 2 * straightY) / quarter)) * Math.PI) / 2
  const x = Math.max(-d, -straightX, d - halfLap)
  const y = Math.max(-straightY, Math.min(straightY, straightY + quarter - turn))
  return {
    x: sign * (x - Math.sin(a) * (radius + side)),
    y: sign * (y + Math.cos(a) * (radius + side)),
    angle: a + (back ? Math.PI : 0),
  }
}

// Sheets contain a side view, then increasingly steep rear and front views.
// Mirror only the right-facing half. Crossing a heading never changes position.
export function raceView(angle: number, quarterSteps: number) {
  const heading = Math.round((angle * 2 * quarterSteps) / Math.PI)
  const mirror = heading > quarterSteps && heading < 3 * quarterSteps
  const view = mirror
    ? 2 * quarterSteps - heading
    : heading >= 3 * quarterSteps
      ? heading - 4 * quarterSteps
      : heading
  const facing = (heading * Math.PI) / (2 * quarterSteps)
  return { row: view < 0 ? quarterSteps - view : view, mirror, facing }
}

// Integrate the current rate since the last physical event.
export function runningTime(h: Runner, elapsed: number) {
  return h.clock + (elapsed - h.at) * h.rate
}

export function progressAt(h: Runner, elapsed: number, total: number) {
  if (h.crossed !== undefined) return 1
  return strideProgress(h, runningTime(h, elapsed), total)
}

export function stepDistance(h: Runner, total: number) {
  return Math.min(total - h.distance, h.sprint ? 2 : 1)
}

export function strideProgress(h: Runner, time: number, total: number) {
  const fraction = clamp(1 - (h.strideEnd - time) / h.strideMs)
  // Open up the existing handicap as the field clears the stalls. Use the
  // actual stride clocks even between updates and on the final step.
  const release = clamp(time / 2400)
  const distance = h.distance + fraction * stepDistance(h, total)
  return (distance - h.lead * (1 - release) ** 2) / total
}

// Follow the leader's position along the centerline. Lane changes at the
// front therefore never tug the camera sideways or change the zoom.
export function raceCamera(front: number, still = false) {
  const point = trackPoint(still ? 0 : front, 0)
  const zoom = 0.875
  return { x: 128 - point.x * zoom, y: 128 - point.y * zoom, zoom }
}

export function leader(positions: number[]) {
  return Math.max(0, ...positions.filter((p) => p < 1))
}

export function gapLabel(front: number, progress: number, total: number) {
  if (progress === 1) return 'FIN'
  if (progress === front) return 'LEAD'
  const gap = Math.round((front - progress) * total)
  return gap ? gap + 'm' : '<1m'
}
