import type { Battle, Action } from './match'
import type { Runner, Shot } from './runners'
import { clamp, floor, hz, mouthY, runnerRadius, ticks, width } from './rules'
type State = Battle['state']
export type Ray = { x: number; y: number; endX: number; endY: number; size: number; field?: boolean }
export type Volley = { rays: Ray[]; at: number }
export type Swipe = { start: number; edge: number; both: boolean; hit: Set<Runner> }
export const sweepTicks = ticks(2)
export const travelTicks = ticks(0.52)
export const windTicks = (s: State, a: Action) =>
  ticks(a.mode === 'negative' ? 2 : a.mode === 'guillotine' ? 0.85 : s.c.blastWarningSeconds)
export const slamTicks = (s: State, a: Action) =>
  ticks(a.mode === 'clap' || a.mode === 'backhand' ? 0.85 : s.c.slamWarningSeconds)
export function slamProgress(s: State, a: Action) {
  const t = (s.tick - a.start) / slamTicks(s, a)
  return a.hold ? Math.min(0.64, t) : clamp(t, 0, 1)
}
export function elbowTarget(s: State) {
  const live = s.runners.filter((r) => r.hp)
  const score = (x: number) => live.filter((r) => Math.abs(r.x - x) <= s.c.slamWidth / 2).length
  return live.reduce((best, r) => (score(r.x) > score(best) ? r.x : best), live[0]?.x ?? width / 2)
}
export function swipeX(s: State, swipe: Swipe, edge: number) {
  const t = clamp((s.tick - swipe.start) / travelTicks, 0, 1)
  const inset = s.c.slamWidth / 2
  return edge + (edge ? -1 : 1) * (inset + (width / 2 - inset) * t)
}
export function rays(s: State, a: Action): Ray[] {
  const size = s.c.blastWidth,
    x = a.x
  const beam = (endX: number, w = size, origin = width / 2): Ray => ({
    x: origin,
    y: mouthY,
    endX,
    endY: floor,
    size: w,
  })
  switch (a.mode) {
    case 'orbital':
      return [{ ...beam(x, size, x), y: 0 }]
    case 'guillotine': {
      const y = floor - 42 - (x / width) * 220
      return [{ x: 0, y, endX: width, endY: y, size: 62 }]
    }
    case 'negative': {
      const gap = Math.max(160, size)
      const center = clamp(x, 520, width - 520)
      const left = Math.max(0, center - gap),
        right = Math.min(width, center + gap)
      return [beam(left / 2, left, left / 2), beam((width + right) / 2, width - right, (width + right) / 2)]
        .filter((b) => b.size > 0)
        .map((b) => ({ ...b, y: 0, field: true }))
    }
    case 'prism': {
      const center = clamp(x, 420, width - 420)
      return [-420, 0, 420].map((d) => beam(center + d, size * 0.42))
    }
    case 'patience':
      return [beam(x, size * (1 + (a.charge ?? 0) * 0.35))]
    case 'sweep':
      return [beam(x, size * 0.68)]
    default:
      return [beam(x)]
  }
}
export function inBeam(r: Runner, beams: Ray[]) {
  return beams.some((b) => {
    const dx = b.endX - b.x,
      dy = b.endY - b.y
    return (
      Math.abs((r.x - b.x) * dy - (r.y - 49 - b.y) * dx) / Math.hypot(dx, dy) <= b.size / 2 + runnerRadius
    )
  })
}

export function shootGun(s: State, a: Action) {
  const { c } = s
  const angle = Math.atan2(floor - mouthY, a.x - width / 2)
  const mode = a.mode
  const big = mode === 'metronome' && ++s.metronome % 10 === 0
  const count = mode === 'shotgun' ? 5 : mode === 'spiral' ? 3 : 1
  for (let i = 0; i < count; i++) {
    const dir =
      mode === 'spiral'
        ? s.tick * 0.047 + (i * 2 * Math.PI) / 3
        : mode === 'shotgun'
          ? angle + (i - 2) * 0.18
          : angle
    const speed = c.gunSpeed * (big ? 0.42 : mode === 'suppress' ? 0.47 : mode === 'spiral' ? 0.48 : 1)
    const vx = speed * Math.cos(dir),
      vy = speed * Math.sin(dir)
    const held = mode === 'delayed'
    const distance = held ? 60 + (s.shots.filter((b) => b.held).length % 6) * 18 : 0
    s.shots.push({
      x: width / 2 + distance * Math.cos(dir),
      y: mouthY + distance * Math.sin(dir),
      vx,
      vy,
      damage: c.gunDamage * (big ? 8 : mode === 'suppress' ? 0.35 : mode === 'shotgun' ? 0.8 : 1),
      hot: s.tick < s.heatedUntil,
      human: false,
      mode,
      giant: big,
      held,
      bounces: mode === 'rubber' ? 2 : 0,
    })
  }
  s.gun = s.tick
  s.sounds.add('gun')
}
export function nearestRunner(s: State, x: number, except?: Runner) {
  return s.runners
    .filter((r) => r.hp && r !== except)
    .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
}
export function turretShot(s: State, r: Runner) {
  const p = nearestRunner(s, r.x, r)
  if (!p) return
  const dx = p.x - r.x,
    dy = p.y - r.y,
    d = Math.hypot(dx, dy) || 1
  s.shots.push({
    x: r.x,
    y: r.y - 55,
    vx: (dx * 550) / d,
    vy: (dy * 550) / d,
    damage: 6,
    human: false,
    source: r,
    ttl: 3 * hz,
  })
}
export function fly(s: State, b: Shot) {
  if (b.ttl !== undefined && --b.ttl <= 0) return false
  if (b.mode === 'seeking' && b.y > (mouthY + floor) / 2) {
    const target = nearestRunner(s, b.x)
    if (target) b.vx += clamp((target.x - b.x) * 4 - b.vx, -45, 45)
  }
  b.x += b.vx / hz
  b.y += b.vy / hz
  if (b.bounces && (b.y > floor || b.x < 0 || b.x > width)) {
    b.bounces--
    if (b.y > floor) {
      b.y = 2 * floor - b.y
      b.vy *= -1
    }
    if (b.x < 0 || b.x > width) {
      b.x = clamp(b.x, 0, width)
      b.vx *= -1
    }
  }
  return b.human || (b.x >= 0 && b.x <= width && b.y >= 0)
}
