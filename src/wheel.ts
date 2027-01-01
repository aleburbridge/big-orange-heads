// Use the match clock for both parts so pausing or skipping frames never loses sync.
export function wheelPose(progress: number, step: number, winner: number, durationMs: number) {
  const start = step / 2
  const end = 360 * 5 - step * (winner + 0.5)
  const travelMs = durationMs * 0.96
  const remaining = Math.max(0, 1 - (progress * durationMs) / travelMs)
  const angle = end - (end - start) * remaining ** 2.5

  // A peg pushes the fingertip right as it passes twelve o'clock. After it
  // slips past, let the finger spring back in real time, even at a crawl.
  const gap = angle % step
  if (gap > step - 3) return { angle, kick: -9 * (1 - (step - gap) / 3) }
  const lastPeg = angle - gap
  if (lastPeg < start || remaining === 0) return { angle, kick: 0 }
  const atContact = ((end - lastPeg) / (end - start)) ** (1 / 2.5)
  const rebound = Math.min(1, ((atContact - remaining) * travelMs) / 130)
  const kick = -9 * Math.cos(rebound * Math.PI * 1.5) * (1 - rebound) ** 2
  return { angle, kick }
}
