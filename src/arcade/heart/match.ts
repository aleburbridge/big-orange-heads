import { copies } from '../../wishes'
import type { Round, Side } from '../../types'
import { record } from '../shared'
import { clamp, eyes, floor, hz, mouthY, runnerRadius, targetY, ticks, width } from './rules'

type Seat = {
  face?: import('../../human').Face
  id: string
  epoch: number
  seq: number
  power: number
  guard: number
  haste: number
  bonus: number
  hp: number
  name: string
  index: number
}
export type Runner = Seat & {
  x: number
  y: number
  move: number
  fire: boolean
  jumping: number
  ammo: number
  reload: number
  nextShot: number
  hit: number
  muzzle: number
}
type Shot = { x: number; y: number; vx: number; vy: number; damage: number; human: boolean }
type Wave = { x: number; direction: number; hit: Set<string> }
type Action = { kind: 'blast' | 'gun' | 'locked' | 'slam'; x: number; start: number }
type Sound = 'shot' | 'gun' | 'jump' | 'tear' | 'slam' | 'beam' | 'warn' | 'hit' | 'out'
export type Battle = ReturnType<typeof battle>
export type Frame = ReturnType<Battle['frame']>

export function battle(round: Pick<Round, 'players' | 'genieId' | 'options' | 'twist' | 'adjustIq'>) {
  const c = { ...round.options.minigames.heartAttack }
  if (round.twist === 'storm') {
    c.weakSpotWidth *= 1.35
    c.waveSpeed *= 1.25
    c.slamWidth *= 1.3
  }
  if (round.twist === 'laser') {
    c.heartPercent = 50
    c.blastWidth *= 1.5
  }

  const maxHp = c.genieHealth + c.healthPerExtraHuman * (round.players.length - 4)
  const seats = round.players.map(({ id, name, wishIds, face }, index) => ({
    face,
    id,
    index,
    name,
    hp: id === round.genieId ? maxHp : c.runnerHealth,
    power: 1 + 0.2 * copies(wishIds, 'power') + 0.07 * (copies(wishIds, 'hybrid') + copies(wishIds, 'burn')),
    guard: 0.85 ** copies(wishIds, 'shield') * 0.93 ** copies(wishIds, 'hybrid'),
    haste: 1 + 0.15 * copies(wishIds, 'haste'),
    bonus: 5 * copies(wishIds, id === round.genieId ? 'beam' : 'jump'),

    epoch: 0,
    seq: -1,
  }))
  const boss = seats.find((p) => p.id === round.genieId)!
  const runners: Runner[] = seats
    .filter((p) => p !== boss)
    .map((p, i, all) => ({
      ...p,
      x: (width * (i + 1)) / (all.length + 1),
      y: floor,
      move: 0,
      fire: false,
      jumping: -1,
      ammo: c.magazine,
      reload: 0,
      nextShot: 0,
      hit: -100,
      muzzle: -100,
    }))
  const actors = [boss, ...runners]
  const s = {
    c,
    boss,
    runners,
    maxHp,
    tick: 0,
    energy: c.initialEnergy,
    action: null as Action | null,
    shots: [] as Shot[],
    waves: [] as Wave[],
    sounds: new Set<Sound>(),
    winner: null as Side | null,
    opened: -100,
    hit: -100,
    impactX: 0,
    beam: -100,
    beamX: 0,
    slam: -100,
    slamX: 0,
    gun: -100,
  }
  let shotAt = 0,
    error = '',
    errorUntil = 0
  function clear(p: Seat) {
    p.epoch++
    p.seq = -1
    if (p === boss) {
      if (s.action?.kind === 'blast' || s.action?.kind === 'gun') s.action = null
      errorUntil = 0
    } else {
      const r = runners.find((r) => r.id === p.id)!
      r.move = 0
      r.fire = false
    }
  }
  function warn(text: string) {
    error = text
    errorUntil = s.tick + hz
  }
  function command(type: string, x: number) {
    const a = s.action
    if (type === 'cancel' || type === 'release') {
      if (a?.kind === 'gun') s.action = null
      if (a?.kind === 'blast') {
        s.action = null
        if (type === 'cancel') return
        if (s.tick - a.start < ticks(c.blastHoldSeconds)) return warn('Hold to aim')
        s.energy -= c.blastCost
        s.action = { kind: 'locked', x, start: s.tick }
        s.sounds.add('warn')
      }
      return
    }
    if (a) {
      if (type === 'aim' && (a.kind === 'gun' || a.kind === 'blast')) a.x = x
      return
    }
    if (type === 'aim') return
    const cost = type === 'gun' ? c.gunCost : type === 'blast' ? c.blastCost : c.slamCost
    if (s.energy < cost) return warn('Need ' + cost + '% energy')
    errorUntil = 0
    if (type === 'left' || type === 'right') {
      s.energy -= c.slamCost
      s.action = { kind: 'slam', x: type === 'left' ? 0 : width, start: s.tick }
      s.sounds.add('warn')
    } else if (type === 'blast' || type === 'gun') s.action = { kind: type, x, start: s.tick }
  }
  function input(id: string, m: unknown) {
    const p = actors.find((p) => p.id === id)
    if (
      !p ||
      !p.hp ||
      s.winner ||
      !record(m) ||
      p.epoch !== m.epoch ||
      typeof m.seq !== 'number' ||
      !Number.isSafeInteger(m.seq) ||
      m.seq <= p.seq
    )
      return
    if (p === boss) {
      const { type, aim } = m
      if (
        typeof type !== 'string' ||
        !['gun', 'blast', 'aim', 'release', 'cancel', 'left', 'right'].includes(type) ||
        typeof aim !== 'number' ||
        !Number.isFinite(aim) ||
        aim < 0 ||
        aim > 1
      )
        return
      if (type === 'aim' && !s.action) return
      command(type, aim * width)
    } else {
      const r = runners.find((r) => r.id === id)!
      if (
        m.type !== 'run' ||
        typeof m.move !== 'number' ||
        ![-1, 0, 1].includes(m.move) ||
        typeof m.jump !== 'boolean' ||
        typeof m.fire !== 'boolean'
      )
        return
      r.move = m.move
      r.fire = m.fire
      if (m.jump && r.jumping < 0) {
        r.jumping = s.tick
        s.sounds.add('jump')
      }
    }
    p.seq = m.seq
  }
  function nextFire(previous: number, rate: number) {
    // Preserve fractional intervals during a burst. After a gap start a new burst.
    const start = Math.ceil(previous) === s.tick ? previous : s.tick
    return start + hz / rate
  }
  function run(r: Runner) {
    r.x = clamp(r.x + (r.move * c.runSpeed) / hz, runnerRadius, width - runnerRadius)
    if (r.jumping >= 0) {
      const t = Math.min(1, (s.tick - r.jumping) / ticks(c.jumpSeconds))
      r.y = floor - 4 * t * (1 - t) * c.jumpHeight
      if (t === 1) r.jumping = -1
    }
    if (r.reload && s.tick >= r.reload) {
      r.ammo = c.magazine
      r.reload = 0
    }
    if (!r.fire || !r.ammo || s.tick < r.nextShot) return
    s.shots.push({
      x: r.x,
      y: r.y - 119,
      vx: 0,
      vy: -c.bulletSpeed,
      damage: r.power * c.bulletDamage,
      human: true,
    })
    r.muzzle = s.tick
    s.sounds.add('shot')
    r.nextShot = nextFire(r.nextShot, c.shotsPerSecond * r.haste)
    if (--r.ammo === 0) r.reload = s.tick + ticks(c.reloadSeconds)
  }
  // Preserve fractional damage bonuses without leaving a rounding residue at zero.
  function damageSeat(p: Seat, amount: number) {
    p.hp -= amount * p.guard
    if (p.hp < 1e-8) p.hp = 0
  }
  function hurt(r: Runner, damage: number) {
    damageSeat(r, damage * boss.power)
    r.hit = s.tick
    s.sounds.add(r.hp ? 'hit' : 'out')
  }
  function attack() {
    const a = s.action
    if (!a) return
    const dx = a.x - width / 2,
      dy = floor - mouthY,
      len = Math.hypot(dx, dy)
    if (a.kind === 'gun' && s.tick >= shotAt) {
      s.energy -= c.gunCost
      s.shots.push({
        x: width / 2,
        y: mouthY,
        vx: (dx / len) * c.gunSpeed,
        vy: (dy / len) * c.gunSpeed,
        damage: c.gunDamage,
        human: false,
      })
      s.gun = s.tick
      shotAt = nextFire(shotAt, c.gunShotsPerSecond)
      s.sounds.add('gun')
      if (s.energy < c.gunCost) {
        s.action = null
        warn('Press again')
      }
    }
    if (a.kind === 'locked' && s.tick - a.start >= ticks(c.blastWarningSeconds)) {
      for (const r of runners) {
        const distance = Math.abs((r.x - width / 2) * dy - (r.y - 49 - mouthY) * dx) / len
        if (r.hp && distance <= c.blastWidth / 2 + runnerRadius) {
          hurt(r, c.blastDamage)
          if (boss.bonus) round.adjustIq(r.id, -boss.bonus)
        }
      }
      s.beam = s.tick
      s.beamX = a.x
      s.action = null
      s.sounds.add('beam')
    }
    if (a.kind === 'slam' && s.tick - a.start >= ticks(c.slamWarningSeconds)) {
      const wave: Wave = { x: a.x, direction: a.x === 0 ? 1 : -1, hit: new Set() }
      for (const r of runners)
        if (r.hp && Math.abs(r.x - a.x) <= c.slamWidth) {
          hurt(r, c.slamDamage)
          wave.hit.add(r.id)
        }
      s.waves.push(wave)
      s.slam = s.tick
      s.slamX = a.x
      s.action = null
      s.sounds.add('slam')
    }
  }
  function projectiles() {
    s.waves = s.waves.filter((w) => {
      w.x += (w.direction * c.waveSpeed) / hz
      for (const r of runners)
        if (r.hp && !w.hit.has(r.id) && Math.abs(r.x - w.x) <= runnerRadius) {
          if (floor - r.y < c.waveHeight) hurt(r, c.waveDamage)
          else if (r.bonus) {
            round.adjustIq(r.id, r.bonus)
            r.bonus = 0
          }
          w.hit.add(r.id)
        }
      return w.x >= 0 && w.x <= width
    })
    // Every shot in this time step sees the same targets, including at the reveal.
    const targets = s.opened < 0 ? eyes : [...eyes, width / 2]
    s.shots = s.shots.filter((b) => {
      b.x += b.vx / hz
      b.y += b.vy / hz
      if (b.human && b.y <= targetY) {
        const weak = targets.some((x) => Math.abs(x - b.x) <= c.weakSpotWidth / 2)
        damageSeat(boss, b.damage * (weak ? c.weakSpotMultiplier : 1))
        s.hit = s.tick
        s.impactX = b.x
        return false
      }
      if (!b.human) {
        // Check the full standing silhouette, including low shots at the edges.
        const r = runners.find(
          (r) =>
            r.hp && Math.hypot(r.x - b.x, clamp(b.y, r.y - 75, r.y - runnerRadius) - b.y) <= runnerRadius + 8,
        )
        if (r) {
          hurt(r, b.damage)
          return false
        }
      }
      return b.y < floor
    })
    if (s.opened < 0 && boss.hp <= (maxHp * c.heartPercent) / 100) {
      s.opened = s.tick
      s.sounds.add('tear')
    }
  }
  function step() {
    if (s.winner) return
    s.tick++
    const rate = (c.energyPerSecond * boss.haste) / hz,
      threshold = c.boostBelowPercent
    // Split a tick at the recharge boundary so a fractional step cannot overcharge.
    const boost = Math.min(rate, Math.max(0, threshold - s.energy) / c.boostMultiplier)
    s.energy = Math.min(100, s.energy + rate + boost * (c.boostMultiplier - 1))
    if (Math.abs(s.energy - threshold) < 1e-8) s.energy = threshold
    if (s.energy > 100 - 1e-8) s.energy = 100
    for (const r of runners) if (r.hp) run(r)
    attack()
    projectiles()
    if (!boss.hp) s.winner = 'humans'
    else if (runners.every((r) => !r.hp)) s.winner = 'genie'
  }
  function frame(p: Seat) {
    const r = runners.find((r) => r.id === p.id)
    return {
      epoch: p.epoch,
      tick: s.tick,
      genie: p === boss,
      hp: Math.ceil(p.hp),
      winner: s.winner,
      energy: s.energy,
      action: s.action?.kind,
      ready: s.action?.kind === 'blast' && s.tick - s.action.start >= ticks(c.blastHoldSeconds),
      error: p === boss && s.tick < errorUntil ? error : '',
      ammo: r?.ammo,
      reload: r ? Math.max(0, r.reload - s.tick) / hz : 0,
      x: r?.x,
      targets: r ? undefined : runners.filter((r) => r.hp).map((r) => r.x),
      waves: r ? s.waves.map((w) => w.x) : undefined,
    }
  }
  return { state: s, actors, step, frame, clear, input }
}
