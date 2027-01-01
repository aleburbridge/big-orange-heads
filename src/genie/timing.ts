import type { SyntheticEvent } from 'react'

const frameMs = 1000 / 20

// Use the same clock for every canvas. A delayed repaint skips missed poses.
export function genieFrame(now: number) {
  return Math.floor(now / frameMs) * frameMs
}

// One complete turn in twelve animation frames, easing into and out of the spin.
export function spinAngle(elapsed: number) {
  const progress = elapsed / 600
  return progress > 0 && progress < 1 ? Math.PI * (1 - Math.cos(Math.PI * progress)) : 0
}

// Step the whole animation so the spring easing between keyframes stays intact.
export function stepGenieMotion({ target, currentTarget }: SyntheticEvent) {
  // A controller rendered in an iframe has its own DOM constructors.
  const view = currentTarget.ownerDocument.defaultView
  if (!view || !(target instanceof view.Element)) return
  for (const animation of target.getAnimations()) {
    const effect = animation.effect
    if (!(effect instanceof view.KeyframeEffect)) continue
    const { duration, easing = 'linear' } = effect.getTiming()
    if (typeof duration !== 'number' || easing.startsWith('steps(')) continue
    // A transition stores its easing on the effect instead of the keyframes.
    if (animation instanceof view.CSSTransition) {
      const frames = effect.getKeyframes()
      frames[0].easing = easing
      effect.setKeyframes(frames)
    }
    effect.updateTiming({ easing: `steps(${Math.max(1, Math.round(duration / frameMs))})` })
  }
}
