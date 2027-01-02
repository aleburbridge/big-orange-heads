import type { Battle } from './match'
import type { Runner, Shot } from './runners'
import { clamp, eyes, floor, mouthY, hz, runnerRadius, ticks, width } from './rules'
import { nearestRunner, turretShot } from './weapons'
type State = Battle['state']
type Point = { x: number; y: number }
type Path = Point & { r: Runner; to: Point }
type Memory = { runners: Map<Runner, Point>; shots: Map<Shot, Point> }
export type Spell = {
  id: string
  x: number
  start: number
  at: number
  end: number
  target?: Runner
  other?: Runner
  aim: number
  held: boolean
  marks: Path[]
  old?: Memory
  eggs: number[]
  spent: number
  hit: Set<Runner>
}
const windup: Record<string, number> = { stop: 0, mirror: 1.2, rewind: 1.2, claw: 0.45 }
const duration: Record<string, number> = {
  claw: 2.6,
  inhale: 1.45,
  wall: 5,
  cannonball: 1.25,
  gravity: 3,
  teeth: 2,
  lens: 4,
  lightning: 5,
  finger: 0.32,
  possess: 2,
  sneeze: 1,
  mines: 7,
  decoy: 6,
  photo: 0.25,
  debt: 3,
  red: 2,
  stop: 3,
  mirror: 0.7,
  parasite: 6,
  hostage: 4,
  rewind: 0.75,
}
const targeted = ['claw', 'cannonball', 'possess', 'finger', 'debt', 'hostage', 'parasite', 'mirror']
export const positionSpells = [
  'claw',
  'cannonball',
  'possess',
  'gravity',
  'mirror',
  'rewind',
  'inhale',
  'sneeze',
]
const point = ({ x, y }: Point) => ({ x, y })
const ground = (r: Runner) => r.jumping < 0 && r.y >= floor - 1
export function remember(s: State) {
  if (!s.rewind) return
  s.history.push({
    runners: new Map(s.runners.map((r) => [r, point(r)])),
    shots: new Map(s.shots.map((b) => [b, point(b)])),
  })
  if (s.history.length > 3 * hz + 1) s.history.shift()
}
export const history = (): Memory[] => []
export function cast(s: State, id: string, x: number, cost: number): string {
  if (s.spell) return 'Special active'
  if (id === 'stop' && s.tick < s.thaw) return 'Time recovering'
  if (id === 'stop') s.thaw = s.tick + 6 * hz
  if (id === 'madBoss') {
    const price = 0.12 * s.maxHp
    if (s.boss.hp <= price || s.energy === s.maxEnergy) return 'Cannot trade'
    s.boss.hp -= price
    s.energy = s.maxEnergy
    s.sounds.add('tear')
    return ''
  }
  const target = targeted.includes(id) ? nearestRunner(s, x) : undefined
  const other =
    target && id === 'mirror'
      ? s.runners
          .filter((r) => r.hp && r !== target)
          .sort((a, b) => Math.abs(b.x - target.x) - Math.abs(a.x - target.x))[0]
      : undefined
  if (id === 'mirror' && !other) return 'Need two runners'
  const old = id === 'rewind' ? s.history[0] : undefined
  if (id === 'rewind' && s.history.length < 3 * hz) return 'Wait 3 seconds'
  const at = s.tick + ticks(windup[id] ?? 0.9)
  const marks: Path[] = []
  if (id === 'mirror' && target && other) {
    marks.push(
      { r: target, ...point(target), to: point(other) },
      { r: other, ...point(other), to: point(target) },
    )
  } else if (old) for (const [r, to] of old.runners) if (r.hp) marks.push({ r, ...point(r), to })
  const aim = target?.x ?? x
  s.spell = {
    id,
    start: s.tick,
    at,
    end: at + ticks(duration[id]),
    x: aim,
    aim,
    held: false,
    target,
    other,
    marks,
    old,
    hit: new Set(),
    spent: 0,
    eggs: [-210, 0, 210].map((dx) => clamp(x, 260, width - 260) + dx),
  }
  s.energy -= cost
  s.sounds.add('warn')
  return ''
}
export function active(s: State, id: string) {
  const p = s.spell
  return !!p && p.id === id && s.tick >= p.at && s.tick < p.end
}
export function barrier(s: State) {
  if (active(s, 'wall')) return { x: s.spell!.x, half: 60 }
}
export function blocked(s: State, x: number, y: number) {
  const wall = barrier(s)
  return (
    (wall && Math.abs(x - wall.x) < wall.half && y > floor - 350) ||
    s.planted.some((h) => Math.abs(x - h.x) <= s.c.slamWidth / 2 && y > floor - 330)
  )
}
export function fence(s: State, r: Runner, before: number) {
  function stop(x: number, half: number) {
    const limit = half + runnerRadius
    if (Math.abs(r.x - x) >= limit) return
    // A barrier forming around someone must never teleport them to an edge.
    if (Math.abs(before - x) < limit) {
      if ((r.x - before) * (before - x) < 0) r.x = before
      return
    }
    r.x = x + Math.sign(before - x) * limit
  }
  const wall = barrier(s)
  if (wall) stop(wall.x, wall.half)
  for (const hand of s.planted) stop(hand.x, s.c.slamWidth / 2)
  r.x = clamp(r.x, runnerRadius, width - runnerRadius)
}
export const falseEyes = (s: State) => (s.opened < 0 ? [620, 980] : eyes)
export function hostageX(s: State) {
  const p = s.spell
  return s.opened < 0 ? eyes[Number((p?.x ?? 0) > width / 2)] : width / 2
}
export function orb(p: Spell, t: number) {
  const d = (p.x + ((p.x < width / 2 ? 1 : -1) * t * 380) / hz + width * 2) % (width * 2)
  return { x: Math.min(d, 2 * width - d), y: floor - 52 + Math.sin(t * 0.08) * 15 }
}
export const toothX = (p: Spell, t: number) =>
  p.x < width / 2 ? (width * t) / (2 * hz) : width * (1 - t / (2 * hz))
export function steer(s: State, x: number, release = false) {
  const p = s.spell
  if (!p || !['claw', 'possess'].includes(p.id) || s.tick < p.at || !p.target) return false
  p.aim = x
  p.held = !release
  if (release && p.id === 'claw') p.end = Math.min(p.end, s.tick + ticks(0.48))
  return true
}
export function puppet(s: State, r: Runner) {
  return !r.hp && s.puppets && s.tick - r.hit >= hz
}
export function stillTime(s: State) {
  return active(s, 'stop')
}
export function spellHint(s: State, r?: Runner) {
  const p = s.spell
  if (!p) return
  if (!r) {
    if (['possess', 'claw'].includes(p.id) && s.tick >= p.at && p.target) return 'Drag special again'
    return
  }
  if (s.tick < p.at) {
    if (p.id === 'photo' || p.id === 'red') return 'Stand still!'
    if (p.id === 'mirror' && p.marks.some((m) => m.r === r)) return 'Jump or leave mirror!'
    if (positionSpells.includes(p.id) && (!p.target || p.target === r)) return 'Jump to escape!'
    if (p.target === r) return 'Move clear!'
  }
  if (active(s, 'red')) return 'Stand still!'
  if (active(s, 'gravity') && p.hit.has(r)) return 'Jump down!'
  if (p.target === r) {
    if (p.id === 'hostage') return 'Jump twice to escape'
    if (p.id === 'debt') return 'Shooting charges bomb'
    if (p.id === 'parasite') return 'Touch to transfer'
    if (p.id === 'possess') return 'Possessed!'
  }
}
export function spellStep(s: State, hurt: (r: Runner, damage: number) => boolean) {
  const p = s.spell
  if (!p) return
  const { id, x, at, end } = p,
    t = s.tick - at,
    live = s.runners.filter((r) => r.hp)
  // A prompt jump still counts if the runner lands before the warning ends.
  const caught = (r: Runner) => ground(r) && r.landed < p.start
  if (t < 0) {
    if (
      id === 'mirror' &&
      p.marks.some((m) => !m.r.hp || m.r.jumping >= p.start || Math.abs(m.x - m.r.x) > 115)
    )
      s.spell = null
    return
  }
  if (s.tick >= end) {
    if (id === 'debt' && p.target?.hp && p.spent) {
      const origin = p.target
      for (const r of live)
        if (Math.abs(r.x - origin.x) < 195) {
          r.explosion = s.tick + 15
          hurt(r, Math.min(42, p.spent * 2))
        }
    }
    s.spell = null
    return
  }
  const last = s.tick === end - 1
  const dir = x < width / 2 ? -1 : 1
  if (!t) {
    if (id === 'cannonball' && p.target) p.x = p.target.x
    if (p.target && (!p.target.hp || Math.abs(p.target.x - x) > 115 || !caught(p.target)))
      p.target = undefined
    if (id === 'mirror' && p.marks.some((m) => !m.r.hp || !caught(m.r) || Math.abs(m.x - m.r.x) > 115)) {
      s.spell = null
      return
    }
    if (id === 'mirror' || id === 'rewind') {
      p.marks = p.marks.filter((m) => caught(m.r) && m.r.hp).map((m) => ({ ...m, ...point(m.r) }))
      if (p.old)
        for (const b of s.shots) {
          // Only move projectiles still in flight. Younger shots return to their launch.
          const prev = p.old.shots.get(b) ?? s.history.find((h) => h.shots.has(b))?.shots.get(b)
          if (prev) Object.assign(b, prev)
        }
      p.old = undefined
    }
    if (id === 'gravity' || id === 'inhale' || id === 'sneeze')
      for (const r of live) if (caught(r)) p.hit.add(r)
    if (id === 'cannonball' && p.target) {
      p.other = nearestRunner(s, p.target.x, p.target)
      p.aim = p.other?.x ?? width - x
    }
    if (id === 'photo') for (const r of live) if (r.move || !ground(r)) hurt(r, 24)
    if (id === 'finger') for (const r of live) if (Math.abs(r.x - x) <= 100) hurt(r, 36)
    if (targeted.includes(id) && id !== 'mirror' && id !== 'finger' && !p.target) {
      s.spell = null
      return
    }
    s.sounds.add('tear')
  }
  const target = p.target
  if (id === 'mirror' || id === 'rewind') {
    const k = t / (end - at - 1),
      smooth = k * k * (3 - 2 * k)
    for (const m of p.marks) {
      const r = m.r
      r.x = m.x + (m.to.x - m.x) * smooth
      r.y = m.y + (m.to.y - m.y) * smooth - Math.sin(Math.PI * k) * 72
      if (last) {
        r.y = m.to.y
        r.jumping = r.y < floor ? s.tick : -1
        r.takeoff = r.y
      }
    }
  }
  if (id === 'gravity' || id === 'inhale' || id === 'sneeze') {
    for (const r of p.hit)
      if (r.hp) {
        const side = r.x === width / 2 ? (r.index % 2 ? 1 : -1) : r.x < width / 2 ? -1 : 1
        if (id === 'gravity') {
          const rising = clamp(Math.min(t, end - 1 - s.tick) / 20, 0, 1)
          const progress = (s.tick - r.jumping) / ticks(s.c.jumpSeconds)
          const jump = r.jumping < 0 ? 0 : 4 * progress * (1 - progress) * Math.min(280, r.jumpHeight)
          r.y = floor - rising * (300 - jump)
        } else if (id === 'sneeze') r.x += dir * 6
        else {
          const k = clamp(Math.min(t, end - 1 - s.tick) / 28, 0, 1)
          r.y = floor - 285 * k
          if (t < 54) r.x += clamp(width / 2 - r.x, -12, 12)
          else r.x += side * 14
        }
      }
  }
  if (target?.hp) {
    const r = target
    if (id === 'possess' && p.held) r.x += clamp(p.aim - r.x, -8, 8)
    if (id === 'claw') {
      const left = p.end - s.tick - 1
      r.y = floor - 175 * clamp(Math.min(t, left) / 18, 0, 1)
      if (left >= ticks(0.45)) r.x += clamp(p.aim - r.x, -10, 10)
      else r.x += (p.aim >= x ? 1 : -1) * 15
      if (last) hurt(r, 20)
    }
    if (id === 'cannonball') {
      const k = clamp(t / 32, 0, 1),
        out = clamp((t - 32) / 42, 0, 1)
      r.x = p.x + (width / 2 - p.x) * k + (p.aim - width / 2) * out
      r.y = floor - (floor - mouthY - 45) * k * (1 - out)
      if (t > 39)
        for (const q of live)
          if (q !== r && Math.hypot(q.x - r.x, q.y - r.y) < 76) {
            hurt(q, 28)
            hurt(r, 28)
            r.takeoff = r.y
            r.jumping = s.tick
            s.spell = null
            return
          }
      if (last) hurt(r, 12)
    }
    if (id === 'debt' && r.muzzle === s.tick - 1) p.spent++
    if (id === 'parasite') {
      if (t % hz === 0) hurt(r, 6)
      const q = live.find((q) => q !== r && Math.hypot(q.x - r.x, q.y - r.y) < 65)
      if (q && t >= p.spent) {
        p.target = q
        p.spent = t + hz
      }
    }
  }
  if (id === 'mines')
    p.eggs = p.eggs.filter((ex) => {
      if (!live.some((r) => ground(r) && Math.abs(r.x - ex) < 52)) return true
      for (const r of live)
        if (Math.abs(r.x - ex) < 106 && floor - r.y < 118) {
          r.explosion = s.tick + 15
          hurt(r, 17)
        }
      return false
    })
  for (const r of live)
    if (r.hp) {
      if (id === 'teeth' && Math.abs(r.x - toothX(p, t)) < 48 && floor - r.y < 90 && !p.hit.has(r)) {
        p.hit.add(r)
        hurt(r, 24)
      }
      if (id === 'lightning') {
        const ball = orb(p, t)
        if (Math.hypot(r.x - ball.x, r.y - 50 - ball.y) < 78 && !p.hit.has(r)) {
          p.hit.add(r)
          hurt(r, 14)
        }
        if (Math.abs(r.x - ball.x) > 120) p.hit.delete(r)
      }
      if (id === 'lens' && t % 24 === 0 && Math.abs(r.x - x) < 115) hurt(r, 7)
      if (id === 'red' && t % 18 === 0 && (r.move || !ground(r))) hurt(r, 10)
    }
}
export function turrets(s: State) {
  for (const r of s.runners) {
    if ((r.hp && r.turretUntil > s.tick && s.tick >= r.turretAt) || (puppet(s, r) && s.tick >= r.turretAt)) {
      turretShot(s, r)
      r.turretAt = s.tick + (r.hp ? 30 : hz)
    }
  }
}
