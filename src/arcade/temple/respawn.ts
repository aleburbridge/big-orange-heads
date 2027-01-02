import { hz, respawnTicks, type Ghost } from './match'

// Start high enough for a long approach and a short, accelerating drop into view.
const ceiling = 13.5
const clamp = (t: number) => Math.min(1, Math.max(0, t))
function smooth(t: number) {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}

// The host already selected the landing block. Keep the camera and the two
// ends of the fall in course coordinates until the final projection. Derive
// every phase from the match clock so neither reconnect nor pause restarts it.
export function respawn(f: Ghost & { tick: number }, reduced: boolean) {
  const from = f.fall
  if (!from || !f.recovering || reduced) return
  const elapsed = f.tick - from.tick
  const fadeTicks = 20
  const settleTicks = 8
  // Start at running speed and coast to rest over the skipped distance.
  // A sideways rescue stays on the same row and needs only the pan.
  const travel = ((f.distance - from.distance) * hz) / f.speed
  const glide = travel ? 1 - (1 - clamp(elapsed / (travel * 2))) ** 2 : 0
  // Establish the new lane early, before the return becomes visible.
  const pan = smooth(elapsed / 40)
  const camera = {
    distance: from.distance + (f.distance - from.distance) * glide,
    x: from.x + (f.x - from.x) * pan,
  }
  if (elapsed < fadeTicks) {
    const sink = clamp((elapsed - 6) / (fadeTicks - 6))
    return {
      camera,
      x: from.x,
      distance: from.distance,
      height: -1.1 * sink * sink,
      // The incoming cat approaches the ceiling as the old one fades.
      incoming: ceiling + 1 - elapsed / fadeTicks,
      alpha: 1 - smooth(sink),
      hurt: true,
      shadow: 0,
      compression: 0,
    }
  }

  // Accelerate from the vault. The contact shadow sharpens at the paws,
  // then the cat absorbs the impact without moving off the landing block.
  const drop = clamp((elapsed - fadeTicks) / (respawnTicks - fadeTicks - settleTicks))
  const contact = clamp(1 - f.recovering / settleTicks)
  const height = ceiling * (1 - drop * (0.26 + 0.74 * drop))
  return {
    camera,
    x: f.x,
    distance: f.distance,
    height,
    incoming: height,
    alpha: 1,
    hurt: false,
    shadow: smooth(1 - height / 9),
    compression: 0.14 * Math.sin(contact * Math.PI) * (1 - contact),
  }
}

export type Landing = { x: number; y: number; scale: number }
export type Drop = NonNullable<ReturnType<typeof respawn>>

// The top of the visible course can be well below the top of the canvas
// on a wide host panel. Fade the pointer as the paws cross that edge.
export function markerPose(drop: Drop, landing: Landing, top: number, inset: number) {
  const entry = (landing.y - top) / landing.scale
  const progress = clamp((ceiling + 1 - drop.incoming) / (ceiling + 1 - entry))
  const visible = (entry - drop.incoming) * landing.scale
  const alpha = smooth(progress * 25) * (1 - smooth(visible / 82))
  if (!alpha) return
  const radius = 21 + 10 * progress
  const margin = inset + radius + 6
  const x = Math.max(margin, Math.min(480 - margin, landing.x))
  return { x, y: top + radius + 6, radius, alpha }
}
