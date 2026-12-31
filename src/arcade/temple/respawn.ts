import { recoveryTicks, type Frame } from './match'

const clamp = (t: number) => Math.min(1, Math.max(0, t))
function smooth(t: number) {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}

// The host already selected the landing block. Keep the camera and the two
// ends of the fall in course coordinates until the final projection. Derive
// every phase from the match clock so neither reconnect nor pause restarts it.
export function respawn(f: Frame, reduced: boolean) {
  const from = f.fall
  if (!from || !f.recovering || reduced) return
  const elapsed = f.tick - from.tick
  const duration = elapsed + f.recovering
  const fadeTicks = 11
  const settleTicks = 8
  // Start at running speed and coast to rest over the skipped distance.
  // A sideways rescue stays on the same row and needs only the pan.
  const travel = duration - recoveryTicks
  const glide = travel ? 1 - (1 - clamp(elapsed / (travel * 2))) ** 2 : 0
  const pan = smooth(elapsed / (duration - settleTicks - 9))
  const camera = {
    distance: from.distance + (f.distance - from.distance) * glide,
    x: from.x + (f.x - from.x) * pan,
  }
  if (elapsed < fadeTicks) {
    const sink = clamp((elapsed - 3) / (fadeTicks - 3))
    return {
      camera,
      x: from.x,
      distance: from.distance,
      height: -1.1 * sink * sink,
      alpha: 1 - smooth(sink),
      hurt: true,
      shadow: 0,
      compression: 0,
    }
  }

  // Accelerate from the vault. The contact shadow sharpens at the paws,
  // then the cat absorbs the impact without moving off the landing block.
  const drop = clamp((elapsed - fadeTicks) / (duration - fadeTicks - settleTicks))
  const contact = clamp(1 - f.recovering / settleTicks)
  const height = 7.35 * (1 - drop * (0.26 + 0.74 * drop))
  return {
    camera,
    x: f.x,
    distance: f.distance,
    height,
    alpha: 1,
    hurt: false,
    shadow: smooth(drop) * 0.5 + 0.5 * (1 - height / 7.35),
    compression: 0.14 * Math.sin(contact * Math.PI) * (1 - contact),
  }
}
