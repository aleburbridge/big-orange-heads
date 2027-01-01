import { copies } from '../../wishes'
import type { Round, Side } from '../../types'
import { record } from '../shared'
import { clamp, eyes, floor, hz, mouthY, runnerRadius, targetY, ticks, width } from './rules'

import { tuning } from './wishOptions'

type Seat = {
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
  iq: number
  dash: boolean
  tapDir: number
  tapAt: number
  dashDir: number
  dashUntil: number
  jumpHeight: number
  warmth: number
  air: number
  stone: number
  dumb: number
  still: number
  burnUntil: number
  nextBurn: number
  cards: string[]
  capacity: number
  chamber: boolean
  misses: number
  studied: number
  remember: number
  repeats: number
  guided: number
  shootTap: number
  doubleUsed: boolean
  takeoff: number
  mimic: boolean
  primed: boolean
  jumpTap: number
  hover: number
  landed: number
  jumps: number
  dive: number
  sprint: number
  direction: number
  charge: number
  emplacements: number
  echoDir: number
  echoAt: number
  dashEcho: number
  brave: number
  ray: number
  linked: boolean
  leaping: boolean
  shield?: { a: Runner; b: Runner }
  unionPartner?: Runner
  together: number
  contacts: Map<Runner, number>
  explosion: number
  review?: { shot: Shot; at: number; spot: number }
  blood: number
  copied: number
  dealt: number
  crash: number
  safe: number
  reserve: number
  echo?: 'wave' | 'locked' | 'slam'
  expiry: number
  lastRun: number
}
type Shot = {
  x: number
  y: number
  vx: number
  vy: number
  damage: number
  human: boolean
  hot?: boolean
  owner?: Runner
  extra?: boolean
  giant?: boolean
  seek?: number
  magazine?: boolean
  echo?: Runner['echo']
}
type Wave = { x: number; direction: number; hit: Set<string> }
type Action = {
  threatened?: Set<string>
  kind: 'blast' | 'goo' | 'gun' | 'locked' | 'slam'
  x: number
  start: number
}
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
  const seats = round.players.map(({ id, name, wishIds }, index) => ({
    id,
    index,
    name,
    hp: id === round.genieId ? maxHp : c.runnerHealth,
    power: 1 + 0.07 * (copies(wishIds, 'hybrid') + copies(wishIds, 'burn')),
    guard: 0.85 ** copies(wishIds, 'shield') * 0.93 ** copies(wishIds, 'hybrid'),
    haste: 1 + 0.15 * copies(wishIds, 'haste'),
    bonus: 5 * copies(wishIds, id === round.genieId ? 'beam' : 'jump'),

    epoch: 0,
    seq: -1,
  }))
  const boss = seats.find((p) => p.id === round.genieId)!
  const wishes = round.players[boss.index].wishIds
  const goo = wishes.includes('goo')
  const rhythm = wishes.includes('rhythm')
  const bulletPierce = wishes.includes('pierce') ? 0.8 : 0
  const heat = copies(wishes, 'heated')
  if (wishes.includes('efficient')) {
    c.blastCost /= 2
    c.blastDamage /= 2
  }
  const capacity = (ids: readonly string[]) => (ids.includes('saw') ? 10 : c.magazine)
  const runners: Runner[] = seats
    .filter((p) => p !== boss)
    .map((p, i, all) => {
      const { iq, wishIds } = round.players[p.index]
      return {
        ...p,
        iq,
        cards: [...wishIds],
        capacity: capacity(wishIds),
        chamber: false,
        misses: 0,
        studied: 0,
        remember: 0,
        repeats: 0,
        guided: 0,
        shootTap: -100,
        doubleUsed: false,
        takeoff: 803,
        mimic: false,
        primed: false,
        jumpTap: -100,
        hover: 0,
        landed: -1,
        jumps: 0,
        dive: 0,
        sprint: 0,
        direction: 0,
        charge: 0,
        emplacements: 0,
        echoDir: 0,
        echoAt: 0,
        dashEcho: 0,
        brave: 0,
        ray: 0,
        linked: false,
        leaping: false,
        together: 0,
        contacts: new Map(),
        explosion: 0,
        blood: 0,
        copied: 0,
        dealt: 0,
        crash: -100,
        safe: 0,
        reserve: 0,
        expiry: 0,
        lastRun: -100,

        dash: wishIds.includes('dash'),
        tapDir: 0,
        tapAt: 0,
        dashDir: 0,
        dashUntil: 0,
        jumpHeight: c.jumpHeight * (wishIds.includes('helium') ? 1.5 : 1),
        warmth: copies(wishIds, 'warmth'),
        air: copies(wishIds, 'air'),
        stone: copies(wishIds, 'stone'),
        dumb: copies(wishIds, 'dumb'),
        still: 0,
        burnUntil: 0,
        nextBurn: 0,
        x: (width * (i + 1)) / (all.length + 1),
        y: floor,
        move: 0,
        fire: false,
        jumping: -1,
        ammo: capacity(wishIds),
        reload: 0,
        nextShot: 0,
        hit: -100,
        muzzle: -100,
      }
    })
  const actors = [boss, ...runners]
  const s = {
    c,
    boss,
    runners,
    maxHp,
    tick: 0,
    energy: c.initialEnergy,
    maxEnergy: wishes.includes('reserves') ? 150 : 100,
    heatedUntil: 0,
    drops: [] as { x: number; until: number }[],
    copies: [] as {
      r: Runner
      x: number
      y: number
      left: number
      next: number
      power: number
      clone: boolean
    }[],
    quakes: [] as { x: number; dx: number; r: Runner }[],

    blobs: [] as { x: number; lands: number }[],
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
  let discounts = 0,
    rhythmUntil = 0
  const slamCost = () => c.slamCost / (s.tick < rhythmUntil ? 2 ** discounts : 1)
  const inGoo = (r: Runner) =>
    r.jumping < 0 && s.blobs.some((b) => s.tick >= b.lands && Math.abs(b.x - r.x) <= c.gooRadius)

  const has = (r: Runner, id: string) => r.cards.includes(id)
  const count = (r: Runner, id: string) => copies(r.cards, id)
  const touching = (a: Runner, b: Runner) =>
    a !== b && b.hp > 0 && Math.abs(a.x - b.x) < 2 * runnerRadius && Math.abs(a.y - b.y) < 2 * runnerRadius
  const nearest = (x: number) => weakSpots().reduce((a, b) => (Math.abs(x - a) <= Math.abs(x - b) ? a : b))
  const inWindow = (r: Runner) =>
    !!r.reload &&
    has(r, 'muscle') &&
    Math.abs(r.reload - s.tick - ticks(c.reloadSeconds) / 2) <= ticks(tuning.reloadWindowSeconds) / 2
  function resetBelt(r: Runner) {
    r.capacity = capacity(r.cards)
    r.ammo = Math.min(r.ammo, r.capacity)
  }
  const guns = (r: Runner) => r.emplacements + Math.floor(r.iq / 50) * count(r, 'galaxy')
  const overdraw = (r: Runner) => has(r, 'coward') && r.iq > 0 && r.fire
  function threatened(r: Runner, a: Action) {
    const dx = a.x - width / 2,
      dy = floor - mouthY
    if (a.kind === 'slam') return Math.abs(r.x - a.x) <= c.slamWidth
    return (
      a.kind === 'locked' &&
      Math.abs((r.x - width / 2) * dy - (r.y - 49 - mouthY) * dx) / Math.hypot(dx, dy) <=
        c.blastWidth / 2 + runnerRadius
    )
  }
  function watch(a: Action) {
    for (const r of runners) r.brave = 0
    a.threatened = new Set(runners.filter((r) => r.hp && threatened(r, a)).map((r) => r.id))
    return a
  }
  function evade(r: Runner, kind: 'wave' | 'locked' | 'slam', initial = true) {
    if (initial && kind !== 'slam' && has(r, 'calculated')) changeIq(r, 10 * count(r, 'calculated'))
    if (kind !== 'wave' && r.brave) {
      volley(r, 1, undefined, r.brave * count(r, 'bravery'))
      r.ray = s.tick + 10
      r.brave = 0
    }
    if (has(r, 'adrenaline')) r.echo = kind
  }
  function echo(r: Runner) {
    copyGun(r, Math.ceil(tuning.echoSeconds * c.shotsPerSecond * r.haste), count(r, 'afterimage'))
  }
  const covering = (r: Runner) => has(r, 'cover') && runners.some((p) => touching(r, p) && p.reload > s.tick)
  function inherit(p: Runner, id: string) {
    if (id === 'donor' || id === 'nakama') return

    p.cards.push(id)
    switch (id) {
      case 'hybrid':
        p.guard *= 0.93
        p.power += 0.07
        break
      case 'shield':
        p.guard *= 0.85
        break
      case 'haste':
        p.haste += 0.15
        break
      case 'jump':
        p.bonus += 5
        break
      case 'dash':
        p.dash = true
        break
      case 'helium':
        p.jumpHeight = c.jumpHeight * 1.5
        break
      case 'saw':
        resetBelt(p)
        break
      case 'warmth':
      case 'stone':
      case 'dumb':
      case 'air':
        p[id]++
        break
    }
  }
  function die(r: Runner) {
    const alive = runners.filter((p) => p.hp && r !== p)
    const originals = round.players[r.index].wishIds.filter((id) => id !== 'donor' && id !== 'nakama')
    if (has(r, 'donor') && alive.length) {
      const distance = (p: Runner) => Math.hypot(p.x - r.x, p.y - r.y)
      const recipient = alive.reduce((a, b) => (distance(a) <= distance(b) ? a : b))
      for (const id of originals) inherit(recipient, id)
    } else if (originals.length) for (const p of alive) if (has(p, 'donor')) inherit(p, originals[0])
    if (has(r, 'witness')) {
      r.crash = s.tick
      damageSeat(boss, 0.3 * r.dealt * count(r, 'witness'))
      s.sounds.add('slam')
    }
  }
  function damageBoss(r: Runner | undefined, amount: number) {
    const before = boss.hp
    damageSeat(boss, amount)
    if (r) r.dealt += before - boss.hp
  }

  function changeIq(r: Runner, delta: number, shared = false) {
    if (round.players[r.index].hasOrangeHead) return
    r.iq = Math.max(0, r.iq + delta)
    round.adjustIq(r.id, delta)
    if (delta > 0 && !shared)
      for (const p of runners) {
        if (p === r || !p.hp || !has(p, 'nepotism') || round.players[p.index].hasOrangeHead) continue
        const amount = delta * count(p, 'nepotism')
        changeIq(p, amount, true)
        p.copied += amount
        volley(p, Math.floor(p.copied / 20), nearest(p.x), tuning.missileDamage)
        p.copied %= 20
      }
  }
  function clear(p: Seat) {
    p.epoch++
    p.seq = -1
    if (p === boss) {
      if (s.action?.kind === 'goo' || s.action?.kind === 'blast' || s.action?.kind === 'gun') s.action = null
      errorUntil = 0
    } else {
      const r = runners.find((r) => r.id === p.id)!
      resetBelt(r)
      r.shootTap = -100
      if (!r.ammo && !r.reload) startReload(r)
      r.jumpTap = -100
      r.echoDir = 0
      r.sprint = 0
      r.direction = 0
      r.tapDir = 0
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
      if (a?.kind === 'blast' || a?.kind === 'goo') {
        s.action = null
        if (type === 'cancel') return
        if (s.tick - a.start < ticks(c.blastHoldSeconds)) return warn('Hold to aim')
        if (a.kind === 'goo') {
          s.energy -= c.gooCost
          s.blobs.push({ x, lands: s.tick + ticks(c.gooFlightSeconds) })
          s.sounds.add('warn')
          return
        }
        s.energy -= c.blastCost
        s.action = watch({ kind: 'locked', x, start: s.tick })
        s.sounds.add('warn')
      }
      return
    }
    if (a) {
      if (type === 'aim' && (a.kind === 'gun' || a.kind === 'blast' || a.kind === 'goo')) a.x = x
      return
    }
    if (type === 'aim' || (type === 'goo' && !goo)) return
    const cost =
      type === 'gun' ? c.gunCost : type === 'blast' ? c.blastCost : type === 'goo' ? c.gooCost : slamCost()
    if (s.energy < cost) return warn('Need ' + cost + ' energy')
    errorUntil = 0
    if (type === 'left' || type === 'right') {
      s.energy -= cost
      if (rhythm) {
        discounts = s.tick < rhythmUntil ? Math.min(2, discounts + 1) : 1
        rhythmUntil = s.tick + 3 * hz
      }
      s.action = watch({ kind: 'slam', x: type === 'left' ? 0 : width, start: s.tick })
      s.sounds.add('warn')
    } else if (type === 'blast' || type === 'goo' || type === 'gun')
      s.action = { kind: type, x, start: s.tick }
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
        !['gun', 'blast', 'goo', 'aim', 'release', 'cancel', 'left', 'right'].includes(type) ||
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
      if (m.fire && !r.fire && inWindow(r)) finishReload(r)
      if (!m.fire && r.fire) resetBelt(r)
      if (m.fire && !r.fire && r.reload && has(r, 'loans')) {
        if (s.tick - r.shootTap <= ticks(c.dashTapSeconds) && r.iq >= 20) {
          changeIq(r, -20)
          finishReload(r)
        } else r.shootTap = s.tick
      }
      if (r.dash && m.move && !r.move && s.tick >= r.dashUntil) {
        if (m.move === r.tapDir && s.tick - r.tapAt <= ticks(c.dashTapSeconds)) {
          r.dashDir = m.move
          if (has(r, 'afterimage') && s.tick >= r.dashEcho) {
            echo(r)
            r.dashEcho = s.tick + ticks(tuning.echoSeconds)
          }

          r.dashUntil = s.tick + ticks(c.dashSeconds)
          r.tapDir = 0
        } else {
          r.tapAt = s.tick
          r.tapDir = m.move
        }
      }
      r.move = m.move
      r.fire = m.fire
      if (!r.fire && !r.ammo && !r.reload) startReload(r)
      if (m.jump) jump(r)
    }
    p.seq = m.seq
  }

  function jump(r: Runner) {
    if (has(r, 'mind')) {
      if (r.jumping >= 0 && s.tick - r.jumpTap <= ticks(c.dashTapSeconds) && r.iq >= 5 && !r.hover) {
        r.hover = 2 * hz
        r.jumpTap = -100
        changeIq(r, -5)
        return
      }
      r.jumpTap = s.tick
    }

    if (inGoo(r) && !has(r, 'ignorance')) return
    const copiedJump = r.jumping >= 0 && r.mimic
    if (r.jumping >= 0) {
      if (r.mimic) r.mimic = false
      else if (has(r, 'ignorance') && r.iq < 50 && !r.doubleUsed) r.doubleUsed = true
      else return
    }
    r.takeoff = r.y
    r.jumping = s.tick
    if (has(r, 'chamber') && r.ammo > 0 && r.ammo < 10) r.chamber = true
    if (r.primed) {
      spread(r, 1)
      r.primed = false
    }
    r.mimic = false
    if (!copiedJump)
      for (const p of runners)
        if (p !== r && p.hp && has(p, 'monkey')) {
          p.mimic = true
          if (r.iq > p.iq) p.primed = true
        }
    if (has(r, 'lava')) r.jumps = Math.min(tuning.lavaLimit, r.jumps + 1)
    if (has(r, 'diving')) r.dive = r.move
    r.leaping = has(r, 'leap') && runners.some((p) => touching(r, p))
    if (r.leaping) copyGun(r, Math.ceil(2 * c.shotsPerSecond * r.haste), 1)
    if (has(r, 'flight') && r.hp < c.runnerHealth / 2) {
      volley(r, 10 * count(r, 'flight'))
      if (r.hp < c.runnerHealth / 4) {
        if (r.reload) finishReload(r)
        else {
          r.ammo = r.capacity
          r.chamber = false
        }
      }
    }

    s.sounds.add('jump')
  }
  function nextFire(previous: number, rate: number) {
    // Preserve fractional intervals during a burst. After a gap start a new burst.
    const start = Math.ceil(previous) === s.tick ? previous : s.tick
    return start + hz / rate
  }
  const stoneBonus = (r: Runner) => r.stone * 5 * Math.min(10, Math.floor(r.still / (hz / 2)))
  function shotBonus(r: Runner) {
    const together =
      r.warmth &&
      r.hp &&
      r.jumping < 0 &&
      runners.some(
        (other) => other !== r && other.hp && other.jumping < 0 && Math.abs(r.x - other.x) < 2 * runnerRadius,
      )
    return (
      stoneBonus(r) +
      (r.jumping >= 0 ? r.air * 25 : 0) +
      r.dumb * Math.max(5, 80 - r.iq) +
      (together ? 50 * r.warmth : 0)
    )
  }
  function move(r: Runner) {
    if (r.jumping < 0 && s.tick - r.landed >= hz) r.jumps = 0
    if (r.dive && (s.tick - r.jumping) % 5 === 0) volley(r, 1)
    if (has(r, 'running')) {
      if (r.move && r.move === -r.direction && r.sprint >= ticks(tuning.runCharge))
        spread(r, 2 * count(r, 'running'))
      if (r.move) {
        r.sprint = r.direction === r.move ? r.sprint + 1 : 1
        r.direction = r.move
        r.lastRun = s.tick
      } else if (s.tick - r.lastRun >= ticks(tuning.turnGraceSeconds)) {
        r.sprint = 0
        r.direction = 0
      }
    }
    if (has(r, 'enjoy')) {
      const full = ticks(tuning.gooChargeSeconds)
      if (!r.move && r.jumping < 0) r.charge = Math.min(full, r.charge + (inGoo(r) ? 5 : 1))
      else {
        if (r.charge >= full) volley(r, count(r, 'enjoy'), nearest(r.x), 6)
        r.charge = 0
      }
    }
    if (r.move && has(r, 'afterimage')) {
      if (r.move === -r.echoDir && s.tick >= r.echoAt) {
        echo(r)
        r.echoAt = s.tick + ticks(tuning.echoSeconds)
      }
      r.echoDir = r.move
    }
    const dx = r.dive
      ? (r.dive * c.runSpeed * 1.4) / hz
      : s.tick <= r.dashUntil
        ? (r.dashDir * c.dashDistance) / ticks(c.dashSeconds)
        : (r.move * c.runSpeed) / hz
    r.x = clamp(r.x + dx, runnerRadius, width - runnerRadius)
    r.still = dx || r.jumping >= 0 ? 0 : r.still + 1
    if (!r.still) r.emplacements = 0
    else if (has(r, 'room') && r.still % hz === 0 && r.iq >= 5 && r.emplacements < 6) {
      changeIq(r, -5)
      r.emplacements++
    }
    if (r.jumping >= 0) {
      if (r.hover > 0 && s.tick - r.jumping >= ticks(c.jumpSeconds) / 2) {
        r.jumping++
        r.hover--
      }
      const t = Math.min(1, (s.tick - r.jumping) / ticks(c.jumpSeconds))
      r.y = Math.max(
        targetY + 125,
        floor - (floor - r.takeoff) * (1 - t) - 4 * t * (1 - t) * r.jumpHeight * (r.leaping ? 1.5 : 1),
      )
      if (t === 1) {
        r.jumping = -1
        r.doubleUsed = false
        if (has(r, 'pogo')) spread(r, count(r, 'pogo'))
        r.landed = s.tick
        r.dive = 0
        if (has(r, 'quake')) for (const dx of [-1, 1]) s.quakes.push({ r, dx, x: r.x })
      }
    }
  }

  function finishReload(r: Runner) {
    if (!r.reload) return
    const previous = r.capacity
    r.reload = 0
    if (r.fire) r.capacity += 10 * count(r, 'belt')

    r.ammo = r.capacity
    r.chamber = false
    volley(r, Math.floor(r.iq / 5) * count(r, 'property'))
    r.shootTap = -100
    if (has(r, 'overtime')) copyGun(r, previous, count(r, 'overtime'), false)
    // Clear reload before following links so each runner finishes at most once.
    for (const p of runners)
      if (
        p.hp &&
        p.reload &&
        (round.players[r.index].nakama === p.id || round.players[p.index].nakama === r.id)
      )
        finishReload(p)
  }
  function startReload(r: Runner) {
    if (r.reload) return
    r.reload = s.tick + ticks(c.reloadSeconds)
    if (has(r, 'potato')) s.shots.push({ ...bullet(r, 12 * count(r, 'potato')), magazine: true, extra: true })
    if (runners.some((p) => p.hp && has(p, 'recycle')))
      s.drops.push({ x: r.x + (r.x < width / 2 ? 85 : -85), until: s.tick + 6 * hz })
    if (has(r, 'reverse')) volley(r, 5 * count(r, 'reverse'), nearest(r.x))
    if (r.reserve) {
      volley(r, r.reserve)
      r.reserve = 0
    }
  }
  function bullet(r: Runner, damage: number, x = r.x, y = r.y - 119, vx = 0): Shot {
    return { x, y, vx, vy: -c.bulletSpeed, damage, human: true, owner: r }
  }
  // Volleys group coincident rounds so uncapped IQ cannot create unbounded objects.
  function volley(r: Runner, n: number, seek?: number, power = 1, x = r.x, y = r.y - 119) {
    if (n <= 0) return
    const rays = Math.min(9, n)
    for (let j = 0; j < rays; j++) {
      const units = Math.floor(n / rays) + (j < n % rays ? 1 : 0)
      s.shots.push({
        ...bullet(
          r,
          units * power * c.bulletDamage * (r.power + shotBonus(r) / 100),
          x + (j - (rays - 1) / 2) * 5,
          y,
        ),
        extra: true,
        seek,
        giant: power >= 5,
      })
    }
  }
  function onHit(r: Runner, b: Shot, spot: number | undefined) {
    if (!r.hp) return
    if (spot === undefined && has(r, 'incompetence') && ++r.misses >= 10) {
      r.misses = 0
      volley(r, count(r, 'incompetence'), nearest(r.x), tuning.missileDamage)
    }
    if (spot !== undefined && has(r, 'education') && ++r.studied >= 10) {
      r.studied = 0
      changeIq(r, 5 * count(r, 'education'))
    }
    if (spot !== undefined && has(r, 'memory')) {
      if (r.remember !== spot) r.repeats = 0
      r.remember = spot
      if (++r.repeats === 10) {
        r.repeats = 0
        r.guided = s.tick + 3 * hz
      }
    }
    if (spot !== undefined) {
      r.review = { shot: b, at: s.tick, spot }
      for (const p of runners) {
        const prev = p.review
        const n = count(p, 'peer') + count(r, 'peer')
        if (!n || p === r || !p.hp || !prev || s.tick - prev.at > hz / 5 || !weakSpots().includes(prev.spot))
          continue
        if (prev.spot === spot && s.opened < 0) continue
        for (const h of [r.review, prev])
          s.shots.push({ ...h.shot, y: targetY + 90, vx: 0, extra: true, damage: h.shot.damage * n })
        p.review = r.review = undefined
        break
      }
    }
    if (spot !== undefined) r.reserve += count(r, 'glass')
  }
  function spread(r: Runner, n: number) {
    for (let i = -2; i <= 2; i++)
      s.shots.push({
        ...bullet(r, n * c.bulletDamage * r.power, r.x, r.y - 100, c.bulletSpeed * 0.27 * i),
        extra: true,
      })
  }
  function copyGun(r: Runner, left: number, power: number, clone = true) {
    s.copies.push({ r, x: r.x, y: r.y, left, next: s.tick, power, clone })
  }

  function shoot(r: Runner) {
    if (r.reload && s.tick >= r.reload) finishReload(r)
    if (guns(r) && s.tick % Math.max(1, Math.round(hz / tuning.satelliteRate)) === 0) {
      for (const side of [-1, 1])
        volley(r, Math.floor((guns(r) + (side === 1 ? 1 : 0)) / 2), undefined, 1, r.x + side * 44)
    }
    if (!r.ammo && !r.reload && !overdraw(r)) startReload(r)
    if (r.reload && has(r, 'lobotomy') && s.tick >= r.nextShot) {
      volley(r, 1)
      r.muzzle = s.tick
      r.nextShot = nextFire(r.nextShot, (c.shotsPerSecond * r.haste) / (r.iq ? 2 : 1))
    }

    if (!r.fire || s.tick < r.nextShot) return
    const borrowed = !r.ammo && !r.reload && overdraw(r)
    if (borrowed) {
      changeIq(r, -1)
      r.ammo = 1
    }

    if (!r.ammo) return
    let damage = (r.power + shotBonus(r) / 100) * c.bulletDamage
    const last = !borrowed && r.ammo === 1 ? count(r, 'last') : 0
    if (last) damage *= 15 * last
    if (r.chamber) damage *= 2

    const shot = bullet(r, damage)
    if (last) shot.giant = true
    if (s.tick < r.guided && weakSpots().includes(r.remember)) shot.seek = r.remember
    if (has(r, 'wall') && (r.x === runnerRadius || r.x === width - runnerRadius)) shot.seek = nearest(r.x)
    if (r.linked) {
      shot.damage *= 2
      shot.y = targetY
    }

    s.shots.push(shot)
    if (has(r, 'saw'))
      for (const side of [-1, 1]) s.shots.push({ ...shot, vx: side * c.bulletSpeed * 0.18, extra: true })
    if (r.jumps) volley(r, r.jumps)
    if (covering(r)) volley(r, count(r, 'cover'), undefined, 1, r.x + 24)
    if (r.blood) volley(r, r.blood)
    if (r.echo) {
      const damage = r.echo === 'locked' ? c.blastDamage : r.echo === 'slam' ? c.slamDamage : c.waveDamage
      s.shots.push({ ...bullet(r, damage * count(r, 'adrenaline')), echo: r.echo, extra: true })
      r.echo = undefined
    }

    r.muzzle = s.tick
    s.sounds.add('shot')
    r.nextShot = nextFire(r.nextShot, c.shotsPerSecond * r.haste)
    if (r.expiry) return

    if (--r.ammo === 0 && !overdraw(r)) startReload(r)
  }
  // Preserve fractional damage bonuses without leaving a rounding residue at zero.
  function damageSeat(p: Seat, amount: number, pierce = 0) {
    p.hp -= amount * (p.guard + (1 - p.guard) * pierce)
    if (p.hp < 1e-8) p.hp = 0
  }
  function hurt(r: Runner, damage: number, pierce = 0, iqLoss = 0) {
    if (r.shield) {
      r.shield.a.shield = r.shield.b.shield = undefined
      return false
    }
    if (s.tick < r.safe) return false
    if (r.expiry) return false
    damageSeat(r, damage * boss.power, pierce)
    if (!r.hp && has(r, 'insurance')) {
      r.hp = 1
      r.expiry = s.tick + 5 * hz
      r.reload = 0
      r.ammo = r.capacity
    } else if (has(r, 'mad') && r.ammo) {
      damageBoss(r, r.ammo * (r.hp ? 2 : 6) * count(r, 'mad'))
      r.explosion = s.tick + 15
      r.ammo = 0
      startReload(r)
    }
    if (has(r, 'emergency') && r.hp) {
      if (r.reload) finishReload(r)
      else {
        r.ammo = r.capacity
        r.chamber = false
      }
    }
    const before = r.iq
    if (iqLoss) changeIq(r, -iqLoss)
    volley(r, (r.iq < before ? 30 : 10) * count(r, 'brain'))
    if (has(r, 'martyr')) {
      for (const p of runners)
        if (p !== r && p.hp && Math.hypot(r.x - p.x, r.y - p.y) < 250) p.safe = s.tick + hz
      volley(r, 5 * count(r, 'martyr'), nearest(r.x))
    }
    r.reserve = 0

    r.hit = s.tick
    if (!r.hp) die(r)
    s.sounds.add(r.hp ? 'hit' : 'out')
    return true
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
        hot: s.tick < s.heatedUntil,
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
        if (!r.hp) continue
        if (threatened(r, a)) hurt(r, c.blastDamage, 0, boss.bonus)
        else if (a.threatened?.has(r.id) || r.brave) evade(r, 'locked', !!a.threatened?.has(r.id))
      }
      if (heat) s.heatedUntil = s.tick + ticks(c.heatedSeconds)
      s.beam = s.tick
      s.beamX = a.x
      s.action = null
      s.sounds.add('beam')
    }
    if (a.kind === 'slam' && s.tick - a.start >= ticks(c.slamWarningSeconds)) {
      const wave: Wave = { x: a.x, direction: a.x === 0 ? 1 : -1, hit: new Set() }
      for (const r of runners)
        if (r.hp && threatened(r, a)) {
          hurt(r, c.slamDamage)
          wave.hit.add(r.id)
        } else if (r.hp && (a.threatened?.has(r.id) || r.brave)) evade(r, 'slam')
      s.waves.push(wave)
      s.slam = s.tick
      s.slamX = a.x
      s.action = null
      s.sounds.add('slam')
    }
  }
  const weakSpots = () => (s.opened < 0 ? eyes : [width / 2])
  function projectiles() {
    s.drops = s.drops.filter((d) => {
      if (s.tick >= d.until) return false
      const p = runners.find(
        (r) =>
          r.hp && r.ammo < r.capacity && has(r, 'recycle') && Math.abs(r.x - d.x) < 40 && floor - r.y < 45,
      )
      if (!p) return true
      p.ammo = Math.min(p.capacity, p.ammo + 15 * count(p, 'recycle'))
      p.reload = 0
      p.chamber = false
      return false
    })
    s.copies = s.copies.filter((g) => {
      if (s.tick >= g.next) {
        volley(g.r, 1, undefined, g.power, g.x, g.y - 119)
        g.next = nextFire(g.next, c.shotsPerSecond * g.r.haste)
        g.left--
      }
      return g.left > 0
    })
    s.quakes = s.quakes.filter((q) => {
      q.x += (q.dx * c.waveSpeed) / hz
      if (q.x > 0 && q.x < width) return true
      damageBoss(q.r, 6 * count(q.r, 'quake'))
      s.impactX = clamp(q.x, 0, width)
      s.hit = s.tick
      return false
    })
    s.blobs = s.blobs.filter((b) => {
      if (s.tick === b.lands) {
        for (const r of runners)
          if (r.hp && Math.hypot(r.x - b.x, floor - r.y) <= c.gooRadius) hurt(r, c.gooDamage)
        s.sounds.add('slam')
      }
      return s.tick < b.lands + ticks(c.gooSeconds)
    })
    s.waves = s.waves.filter((w) => {
      w.x += (w.direction * c.waveSpeed) / hz
      for (const r of runners)
        if (r.hp && !w.hit.has(r.id) && Math.abs(r.x - w.x) <= runnerRadius) {
          if (
            has(r, 'pogo') &&
            ((r.jumping >= 0 &&
              s.tick - r.jumping >= ticks(c.jumpSeconds) / 2 &&
              floor - r.y < c.waveHeight) ||
              r.landed === s.tick)
          ) {
            r.jumping = s.tick
            r.takeoff = r.y
            spread(r, count(r, 'pogo') * (r.landed === s.tick ? 1 : 2))
            w.hit.add(r.id)
            continue
          }
          if (floor - r.y < c.waveHeight) hurt(r, c.waveDamage)
          else {
            evade(r, 'wave')
            if (r.bonus) {
              changeIq(r, r.bonus)
              r.bonus = 0
            }
          }
          w.hit.add(r.id)
        }
      return w.x >= 0 && w.x <= width
    })
    // Every shot in this time step sees the same targets, including at the reveal.
    const targets = weakSpots()
    // Hits may emit additional shots. Only advance shots already in flight.
    const flying = s.shots
    s.shots = []
    for (const b of flying) {
      if (b.seek !== undefined)
        b.vx = ((b.seek - b.x) * c.bulletSpeed) / Math.max(c.bulletSpeed / hz, b.y - targetY)
      if (
        b.magazine &&
        s.action?.kind === 'slam' &&
        b.y <= 500 &&
        Math.abs(s.action.x - b.x) <= c.slamWidth
      ) {
        s.action = null
        s.sounds.add('tear')
      }

      b.x += b.vx / hz
      b.y += b.vy / hz
      if (b.human && b.y <= targetY) {
        const spot = targets.find((x) => Math.abs(x - b.x) <= c.weakSpotWidth / 2)
        const weak = spot !== undefined
        if (b.owner && !b.extra) onHit(b.owner, b, spot)

        damageBoss(b.owner, b.damage * (weak ? c.weakSpotMultiplier : 1))
        s.hit = s.tick
        s.impactX = b.x
        continue
      }
      if (!b.human) {
        // Check the full standing silhouette, including low shots at the edges.
        const r = runners.find(
          (r) =>
            r.hp && Math.hypot(r.x - b.x, clamp(b.y, r.y - 75, r.y - runnerRadius) - b.y) <= runnerRadius + 8,
        )
        if (r) {
          if (r.reload && has(r, 'reverse')) {
            volley(r, count(r, 'reverse'), nearest(r.x), b.damage)
            continue
          }
          if (covering(r)) {
            volley(r, count(r, 'cover'), undefined, b.damage)
            continue
          }
          if (!hurt(r, b.damage, bulletPierce)) continue
          if (b.hot && r.hp) {
            if (r.burnUntil <= s.tick) r.nextBurn = s.tick + hz / 2
            r.burnUntil = s.tick + ticks(c.burnSeconds)
          }
          continue
        }
      }
      if (b.y < floor) s.shots.push(b)
    }
    if (s.opened < 0 && boss.hp <= (maxHp * c.heartPercent) / 100) {
      s.opened = s.tick
      s.sounds.add('tear')
    }
  }
  function step() {
    if (s.winner) return
    s.tick++
    const rate = (c.energyPerSecond * boss.haste) / hz,
      threshold = (s.maxEnergy * c.boostBelowPercent) / 100
    // Split a tick at the recharge boundary so a fractional step cannot overcharge.
    const boost = Math.min(rate, Math.max(0, threshold - s.energy) / c.boostMultiplier)
    s.energy = Math.min(s.maxEnergy, s.energy + rate + boost * (c.boostMultiplier - 1))
    if (Math.abs(s.energy - threshold) < 1e-8) s.energy = threshold
    if (s.energy > s.maxEnergy - 1e-8) s.energy = s.maxEnergy
    // All shots use the same tick’s positions, regardless of seat order.
    for (const r of runners)
      if (r.hp && r.expiry && s.tick >= r.expiry) {
        r.hp = 0
        die(r)
        s.sounds.add('out')
      }
    for (const r of runners) if (r.hp) move(r)
    for (const r of runners)
      r.linked = !!(
        r.hp &&
        r.ammo &&
        r.fire &&
        has(r, 'squad') &&
        runners.some((p) => touching(r, p) && p.fire && p.ammo)
      )
    for (const r of runners) {
      if (r.shield && (!r.shield.a.hp || !r.shield.b.hp)) r.shield = undefined
      if (!r.hp || !has(r, 'union')) continue
      const partner = !r.shield ? runners.find((p) => !p.shield && touching(r, p)) : undefined
      if (r.unionPartner !== partner) {
        r.together = 0
        r.unionPartner = partner
      }
      if (partner && ++r.together >= 3 * hz) {
        r.shield = partner.shield = { a: r, b: partner }
        r.together = 0
      }
    }
    for (const r of runners)
      if (r.hp && has(r, 'space'))
        for (const p of runners) {
          const last = r.contacts.get(p) ?? -Infinity
          if (!touching(r, p)) {
            if (last === Infinity) r.contacts.set(p, s.tick + 2 * hz)
            continue
          }
          if (last <= s.tick && (r.move || p.move)) {
            damageBoss(r, 15 * count(r, 'space'))
            r.explosion = s.tick + 15
          }
          r.contacts.set(p, Infinity)
        }
    for (const r of runners) r.blood = 0
    for (const r of runners)
      if (r.hp && has(r, 'blood')) {
        const p = runners.find((p) => touching(r, p))
        if (!p) continue
        if (s.tick % 12 === 0) {
          const d = clamp((r.hp - p.hp) / 2, -1, 1)
          r.hp -= d
          p.hp += d
        }
        if (Math.abs(r.hp - p.hp) < 1e-7) {
          const n = count(r, 'blood')
          p.blood += n
          r.blood += n
        }
      }

    for (const r of runners) if (r.hp) shoot(r)
    for (const r of runners) {
      const a = s.action
      if (!a || !a.threatened) {
        r.brave = 0
        continue
      }
      if (r.hp && has(r, 'bravery') && threatened(r, a)) {
        r.brave++
      }
    }
    attack()
    for (const r of runners) {
      if (r.hp && s.tick <= r.burnUntil && s.tick === r.nextBurn) {
        hurt(r, heat * c.burnDamagePerHalfSecond)
        r.nextBurn += hz / 2
      }
    }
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
      maxEnergy: s.maxEnergy,
      slamCost: slamCost(),
      blastCost: c.blastCost,
      goo: !r && goo,
      heated: s.tick < s.heatedUntil,
      stuck: r && inGoo(r) && !has(r, 'ignorance'),
      burning: r && r.burnUntil > s.tick,
      dash: r?.dash,
      bonus: r && shotBonus(r),
      action: s.action?.kind,
      ready:
        (s.action?.kind === 'blast' || s.action?.kind === 'goo') &&
        s.tick - s.action.start >= ticks(c.blastHoldSeconds),
      error: p === boss && s.tick < errorUntil ? error : '',
      chamber:
        r && (r.chamber ? 'armed' : has(r, 'chamber') && r.ammo > 0 && r.ammo < 10 ? 'jump' : undefined),
      quick: r && inWindow(r),
      loan: r && r.reload && has(r, 'loans') && r.iq >= 20,
      spending: r && !r.ammo && !r.reload && overdraw(r),
      hover: r?.hover,
      cannon: r && r.charge >= ticks(tuning.gooChargeSeconds),
      bank: r?.reserve,
      echo: r?.echo,
      insured: r?.expiry ? Math.ceil((r.expiry - s.tick) / hz) : 0,
      ammo: r?.ammo,
      capacity: r?.capacity,
      iq: r?.iq,
      reload: r ? Math.max(0, r.reload - s.tick) / hz : 0,
      x: r?.x,
      targets: r ? undefined : runners.filter((r) => r.hp).map((r) => r.x),
      weakSpots: r ? weakSpots() : undefined,
      waves: r ? s.waves.map((w) => w.x) : undefined,
    }
  }
  return { state: s, actors, step, frame, clear, input }
}
