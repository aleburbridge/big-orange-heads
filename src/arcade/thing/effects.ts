import { dt, solid, type Point } from './world'

// Each row in effects.webp samples a source timeline at twelve frames.
type Sprite = Point & {
  row: number
  age: number
  duration: number
  size: number
  angle: number
  vx: number
  vy: number
  gravity: number
  spin: number
  bounces: number
}
export const casingSounds = [
  [140, 87, 120],
  [80, 64, 100],
  [146, 110, 116],
]
export const impacts = [149, 102, 56, 128]
export const ricochets = [124, 88, 84]
export const steps = [141, 138, 147, 73]
export const hits = [143, 98, 85]

export function createEffects() {
  const sprites: Sprite[] = []
  const sounds: number[] = []
  // Variation must never use the match's random draws for spawns and rewards.
  let seed = 143
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pick = (ids: number[]) => ids[Math.floor(random() * ids.length)]
  function add(row: number, x: number, y: number, duration: number, size = 1, angle = 0) {
    const sprite = { row, x, y, duration, size, angle, age: 0, vx: 0, vy: 0, gravity: 0, spin: 0, bounces: 0 }
    sprites.push(sprite)
    return sprite
  }
  function step() {
    for (let i = sprites.length - 1; i >= 0; i--) {
      const p = sprites[i]
      if (++p.age >= p.duration) {
        sprites.splice(i, 1)
        continue
      }
      if (p.gravity) {
        p.vy += p.gravity * dt
        if (solid(p.x + p.vx * dt, p.y)) p.vx *= -0.38
        const y = p.y + p.vy * dt
        if (solid(p.x, y)) {
          if (p.vy < 0) p.vy *= -0.3
          else {
            p.y = Math.floor(y) - 0.045
            if (p.row < 3) {
              if (!p.bounces) sounds.push(pick(casingSounds[p.row]))
              if (++p.bounces >= 3 || p.vy < 2) {
                p.vx = p.vy = p.gravity = p.spin = p.angle = 0
              } else {
                p.vy *= -0.39
                p.vx *= 0.6
                p.spin *= -0.5
              }
            } else if (p.row === 9) {
              p.duration = p.age + 1
            } else p.vx = p.vy = p.gravity = 0
          }
        } else p.y = y
      } else p.y += p.vy * dt
      p.x += p.vx * dt
      p.angle += p.spin * dt
    }
  }
  function fire(
    hero: Point,
    angle: number,
    weapon: { casing: number; barrel: number; port: number; offset: number; sound: number },
  ) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle),
      side = dx < 0 ? -1 : 1
    // Rotate each gun's barrel and ejection markers around the character's hand.
    const x = hero.x - (dy * weapon.offset * side) / 50,
      y = hero.y - 0.88 + (dx * weapon.offset * side) / 50
    const mx = x + (dx * weapon.barrel) / 50,
      my = y + (dy * weapon.barrel) / 50
    const smoke = add(8, mx, my, 21, 0.5, angle)
    smoke.vx = dx * 1.2
    smoke.vy = -1 + dy
    add(14, mx, my, 4, 0.8, angle)
    sounds.push(weapon.sound)
    if (weapon.casing < 0) return
    const shell = add(weapon.casing, x + (dx * weapon.port) / 50, y + (dy * weapon.port) / 50, 340, 0.34)
    shell.vx = -side * (2 + random() * 3)
    shell.vy = -5 - random() * 3
    shell.gravity = 27
    shell.spin = side * (13 + random() * 12)
  }
  function blood(at: Point, angle: number, fatal: boolean) {
    const size = fatal ? 1.35 : 0.83
    add(pick([4, 5, 6]), at.x, at.y, 16, size, angle)
    add(pick([16, 17, 18]), at.x, at.y, 15, size, angle)
    const reach = (0.6 + random()) * size
    add(
      3,
      at.x + Math.cos(angle) * reach,
      at.y + Math.sin(angle) * reach,
      620,
      size * (0.75 + random() * 0.55),
      angle,
    )
    sounds.push(pick(hits))
  }
  function fall(p: Point, genie: boolean, dir: number) {
    const body = add(genie ? 13 : pick([10, 11, 12]), p.x, p.y, genie ? 240 : 104, dir)
    body.gravity = 39
    body.vx = dir * 0.65
  }
  function impact(at: Point, angle: number) {
    sounds.push(pick(random() < 0.22 ? ricochets : impacts))
    for (let i = 0; i < 5; i++) {
      const a = angle + Math.PI + (random() - 0.5) * 2.7
      const p = add(9, at.x, at.y, 9 + random() * 9, 0.44, a)
      p.vx = Math.cos(a) * (4 + random() * 6)
      p.vy = Math.sin(a) * 7 - 3
      p.gravity = 30
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    add(8, at.x, at.y, 14, 0.35).vy = -1.5
  }
  function explode(at: Point) {
    add(7, at.x, at.y, 24, 2.6)
    for (let i = 0; i < 6; i++) {
      const puff = add(8, at.x, at.y, 38 + random() * 15, 1.4 + random(), i)
      puff.vx = Math.cos(i) * 3.8
      puff.vy = Math.sin(i) * 3.8 - 1
    }
    sounds.push(111)
  }
  return {
    sprites,
    sounds,
    step,
    fire,
    blood,
    fall,
    impact,
    explode,
    footstep: () => sounds.push(pick(steps)),
  }
}
