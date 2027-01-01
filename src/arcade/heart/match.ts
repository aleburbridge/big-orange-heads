import { copies } from '../../wishes'
import type { Round, Side } from '../../types'
import { record } from '../shared'
import { clamp, eyes, floor, hz, mouthY, runnerRadius, targetY, ticks, width } from './rules'

import { modesFor, gunCost } from './arsenal'
import {
  rays,
  inBeam,
  elbowTarget,
  shootGun,
  slamTicks,
  windTicks,
  sweepTicks,
  travelTicks,
  swipeX,
  fly,
  type Volley,
  type Swipe,
} from './weapons'
import {
  active,
  blocked,
  cast,
  falseEyes,
  fence,
  history,
  hostageX,
  remember,
  spellHint,
  spellStep,
  steer,
  stillTime,
  turrets,
  type Spell,
} from './special'
import { tuning } from './wishOptions'

import { combatants, has, count, type Seat, type Runner, type Shot } from './runners'
export type { Runner } from './runners'
type Wave = {
  speed?: number
  bounce?: boolean
  delay?: number
  x: number
  direction: number
  hit: Set<string>
}
export type Action = {
  mode?: string
  hold?: boolean
  charge?: number
  edge?: number
  steer?: number
  hit?: Set<Runner>
  threatened?: Set<string>
  kind: 'special' | 'sweeping' | 'blast' | 'goo' | 'gun' | 'locked' | 'slam'
  x: number
  start: number
}
type Sound = 'shot' | 'gun' | 'jump' | 'tear' | 'slam' | 'beam' | 'warn' | 'hit' | 'out'
export type Battle = ReturnType<typeof battle>
export type Frame = ReturnType<Battle['frame']>

export function battle(
  round: Pick<Round, 'players' | 'genieId' | 'options' | 'twist' | 'adjustIq' | 'random'>,
) {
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
  const { runners, boss, capacity, resetBelt, donate } = combatants(round, c, maxHp)
  const wishes = round.players[boss.index].wishIds
  const modes = modesFor(wishes)
  const goo = wishes.includes('goo')
  const rhythm = wishes.includes('rhythm')
  const bulletPierce = wishes.includes('pierce') ? 0.8 : 0
  const heat = copies(wishes, 'heated')
  if (wishes.includes('efficient')) {
    c.blastCost /= 2
    c.blastDamage /= 2
  }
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
    puppets: wishes.includes('puppets'),
    rewind: wishes.includes('rewind'),
    history: history(),
    spell: null as Spell | null,
    metronome: 0,
    thaw: 0,
    beams: [] as Volley[],
    planted: [] as { x: number; until: number; edge: number }[],
    swipe: null as Swipe | null,
    follow: null as Action | null,
    slamCenter: 0,
    repeat: [] as Action[],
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

  const touching = (a: Runner, b: Runner) =>
    a !== b && b.hp > 0 && Math.abs(a.x - b.x) < 2 * runnerRadius && Math.abs(a.y - b.y) < 2 * runnerRadius
  const nearest = (x: number) => weakSpots().reduce((a, b) => (Math.abs(x - a) <= Math.abs(x - b) ? a : b))
  const inWindow = (r: Runner) =>
    !!r.reload &&
    has(r, 'muscle') &&
    Math.abs(r.reload - s.tick - ticks(c.reloadSeconds) / 2) <= ticks(tuning.reloadWindowSeconds) / 2
  const guns = (r: Runner) => r.emplacements + Math.floor(r.iq / 50) * count(r, 'galaxy')
  const overdraw = (r: Runner) => has(r, 'coward') && r.iq > 0 && r.fire
  function threatened(r: Runner, a: Action) {
    if (a.kind === 'slam') {
      if (a.mode === 'clap' || a.mode === 'backhand')
        return (a.mode === 'clap' || (r.x - width / 2) * (a.x - width / 2) >= 0) && floor - r.y < 100
      return Math.abs(r.x - a.x) <= c.slamWidth / (a.mode === 'elbow' ? 2 : 1)
    }
    return a.kind === 'locked' && inBeam(r, rays(s, a))
  }
  function watch(a: Action) {
    for (const r of runners) r.brave = 0
    a.threatened = new Set(runners.filter((r) => r.hp && threatened(r, a)).map((r) => r.id))
    return a
  }
  function evade(r: Runner, kind: 'wave' | 'locked' | 'slam', initial = true) {
    if (initial && kind !== 'slam' && has(r, 'calculated'))
      changeIq(r, 10 * count(r, 'calculated'), 'Calculated Risk')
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
  let firstDeaths: Runner[] | undefined = []
  function die(r: Runner) {
    r.hit = s.tick
    firstDeaths?.push(r)
    donate(r)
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

  function changeIq(r: Runner, delta: number, reason?: string, shared = false) {
    if (round.players[r.index].hasOrangeHead) return
    r.iq = Math.max(0, r.iq + delta)
    round.adjustIq(r.id, delta, reason)
    if (delta > 0 && !shared)
      for (const p of runners) {
        if (p === r || !p.hp || !has(p, 'nepotism') || round.players[p.index].hasOrangeHead) continue
        const amount = delta * count(p, 'nepotism')
        changeIq(p, amount, 'Nepotism', true)
        p.copied += amount
        volley(p, Math.floor(p.copied / 20), nearest(p.x), tuning.missileDamage)
        p.copied %= 20
      }
  }
  function releaseGun() {
    for (const b of s.shots) if (b.held) b.held = false
    if (s.action?.kind === 'gun') s.action = null
  }
  function clear(p: Seat) {
    p.epoch++
    p.seq = -1
    if (p === boss) {
      releaseGun()
      if (s.action?.kind === 'special' || s.action?.kind === 'goo' || s.action?.kind === 'blast')
        s.action = null
      if (s.action?.hold) command('cancel', s.action.x)
      if (s.spell) s.spell.held = false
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
  function command(type: string, x: number, mode?: string) {
    const a = s.action
    if (type === 'cancel' || type === 'release') {
      if (a?.kind === 'gun') releaseGun()
      if (a?.kind === 'slam' && a.hold) {
        a.hold = false
        a.start = Math.max(a.start, s.tick - Math.floor(slamTicks(s, a) * 0.64))
        return
      }
      if (a?.kind === 'special') {
        s.action = null
        if (type === 'release') {
          const issue = cast(s, a.mode!, x, modes.find((m) => m.id === a.mode)!.cost)
          if (issue) warn(issue)
        }
        return
      }
      if (!a && s.spell?.held) steer(s, x, true)
      if (a?.kind === 'sweeping') return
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
        s.action = watch({ kind: 'locked', mode: a.mode, charge: a.charge, x, start: s.tick })
        s.sounds.add('warn')
      }
      return
    }
    if (a) {
      if (type === 'aim') {
        if (a.kind === 'sweeping' || (a.kind === 'locked' && a.mode === 'sweep')) a.steer = x
        if (['gun', 'blast', 'goo', 'special'].includes(a.kind)) a.x = x
      }
      return
    }
    if (type === 'aim') {
      if (s.spell?.held) steer(s, x)
      return
    }
    if (s.spell?.id === 'red') return warn('Red light')
    if (type === 'special' && steer(s, x)) return
    if (type === 'goo' && !goo) return
    const slam = type === 'left' || type === 'right'
    const slot = slam ? 'slam' : type
    const card = modes.find((m) => m.slot === slot && m.id === mode)
    if ((mode && !card) || (type === 'special' && !card)) return
    if (type === 'special' && s.spell) return warn('Special active')
    if (slam && (s.follow || s.swipe || s.planted.length)) return warn('Hands busy')
    const cost =
      type === 'special'
        ? card!.cost
        : type === 'gun'
          ? gunCost(c.gunCost, mode)
          : type === 'blast'
            ? c.blastCost
            : type === 'goo'
              ? c.gooCost
              : slamCost()
    if (s.energy < cost) return warn('Need ' + cost + ' energy')
    errorUntil = 0
    if (type === 'left' || type === 'right') {
      s.energy -= cost
      if (rhythm) {
        discounts = s.tick < rhythmUntil ? Math.min(2, discounts + 1) : 1
        rhythmUntil = s.tick + 3 * hz
      }
      const edge = type === 'left' ? 0 : width
      s.action = watch({
        kind: 'slam',
        mode,
        edge,
        x: mode === 'elbow' ? elbowTarget(s) : edge,
        start: s.tick,
        hold: mode === 'feint',
      })
      s.sounds.add('warn')
    } else if (type === 'special' || type === 'blast' || type === 'goo' || type === 'gun')
      s.action = { kind: type, x, mode, start: s.tick }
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
        !['special', 'gun', 'blast', 'goo', 'aim', 'release', 'cancel', 'left', 'right'].includes(type) ||
        typeof aim !== 'number' ||
        !Number.isFinite(aim) ||
        aim < 0 ||
        aim > 1
      )
        return
      if (type === 'aim' && !s.action && !s.spell?.held) return
      if (m.mode !== undefined && typeof m.mode !== 'string') return
      command(type, aim * width, m.mode)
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
          changeIq(r, -20, 'Student Loans')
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
        changeIq(r, -5, 'Mind Over Matter')
        return
      }
      r.jumpTap = s.tick
    }

    if (inGoo(r) && !has(r, 'ignorance') && !active(s, 'gravity')) return
    const copiedJump = r.jumping >= 0 && r.mimic
    if (r.jumping >= 0) {
      if (r.mimic) r.mimic = false
      else if (has(r, 'ignorance') && r.iq < 50 && !r.doubleUsed) r.doubleUsed = true
      else return
    }
    if (active(s, 'hostage') && s.spell?.target === r && ++s.spell.spent >= 2) s.spell = null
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
    const controlled = s.spell?.target === r && s.spell.held && active(s, 'possess')
    const dx = controlled
      ? 0
      : r.dive
        ? (r.dive * c.runSpeed * 1.4) / hz
        : s.tick <= r.dashUntil
          ? (r.dashDir * c.dashDistance) / ticks(c.dashSeconds)
          : (r.move * c.runSpeed) / hz
    r.x = clamp(r.x + dx + r.shove, runnerRadius, width - runnerRadius)
    r.shove = Math.abs(r.shove) < 0.25 ? 0 : r.shove * 0.91
    if (r.jumping < 0) r.y = floor
    r.still = dx || r.shove || r.jumping >= 0 ? 0 : r.still + 1
    if (!r.still) r.emplacements = 0
    else if (has(r, 'room') && r.still % hz === 0 && r.iq >= 5 && r.emplacements < 6) {
      changeIq(r, -5, 'Room Temperature IQ')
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
    r.chamber = false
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
      changeIq(r, 5 * count(r, 'education'), 'Higher Education')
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
      changeIq(r, -1, 'Reloading Is for Cowards')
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

    if (--r.ammo === 0) {
      r.chamber = false
      if (!overdraw(r)) startReload(r)
    }
  }
  // Preserve fractional damage bonuses without leaving a rounding residue at zero.
  function damageSeat(p: Seat, amount: number, pierce = 0) {
    p.hp -= amount * (p.guard + (1 - p.guard) * pierce)
    if (p.hp < 1e-8) p.hp = 0
  }
  function hurt(r: Runner, damage: number, pierce = 0, attack?: 'laser' | 'fist') {
    if (!r.hp) return false
    if (r.shield) {
      r.shield.a.shield = r.shield.b.shield = undefined
      return false
    }
    if (s.tick < r.safe) return false
    if (r.expiry) return false
    damageSeat(r, damage * boss.power, pierce)
    r.reserve = 0
    if (!r.hp && has(r, 'insurance')) {
      r.hp = 1
      r.expiry = s.tick + 5 * hz
      r.chamber = false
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
    if (attack === 'laser') changeIq(r, -5 - boss.bonus, 'Hit by lazer')
    if (attack === 'fist') changeIq(r, -20, 'Hit by fist')
    volley(r, (r.iq < before ? 30 : 10) * count(r, 'brain'))
    if (has(r, 'martyr')) {
      for (const p of runners)
        if (p !== r && p.hp && Math.hypot(r.x - p.x, r.y - p.y) < 250) p.safe = s.tick + hz
      volley(r, 5 * count(r, 'martyr'), nearest(r.x))
    }

    r.hit = s.tick
    if (!r.hp) die(r)
    s.sounds.add(r.hp ? 'hit' : 'out')
    return true
  }
  function strike(a: Action) {
    const edge = a.edge ?? a.x
    if (a.mode === 'clap' || a.mode === 'backhand') {
      s.swipe = { start: s.tick, edge, both: a.mode === 'clap', hit: new Set() }
      return
    }
    const wave: Wave = { x: a.x, direction: edge === 0 ? 1 : -1, hit: new Set(), bounce: a.mode === 'newton' }
    for (const r of runners) {
      if (!r.hp) continue
      if (threatened(r, a)) {
        hurt(r, c.slamDamage, 0, 'fist')
        wave.hit.add(r.id)
      } else if (a.threatened?.has(r.id) || r.brave) evade(r, 'slam')
    }
    if (a.mode === 'sticky')
      s.planted.push({ edge, x: edge ? width - c.slamWidth / 2 : c.slamWidth / 2, until: s.tick + 3 * hz })
    if (a.mode === 'double')
      s.follow = watch({ kind: 'slam', x: width - edge, start: s.tick + hz - ticks(c.slamWarningSeconds) })
    if (a.mode === 'elbow') s.waves.push({ ...wave, hit: new Set(wave.hit), direction: -wave.direction })
    if (a.mode === 'quakeSlam')
      for (let i = 1; i <= 2; i++)
        s.waves.push({ ...wave, hit: new Set(), delay: i * hz, speed: 1 + i * 0.15 })
    s.waves.push(wave)
    s.slam = s.tick
    s.slamX = edge
    s.slamCenter = a.mode === 'elbow' ? a.x : edge ? width - c.slamWidth / 2 : c.slamWidth / 2
    s.sounds.add('slam')
  }
  function fireBeam(a: Action) {
    const lines = rays(s, a)
    const sweeping = a.kind === 'sweeping'
    for (const r of runners) {
      if (!r.hp || a.hit?.has(r)) continue
      if (inBeam(r, lines)) {
        const power = sweeping ? 0.65 : a.mode === 'negative' ? 0.5 : 1 + (a.charge ?? 0) * 0.35
        hurt(r, c.blastDamage * power, 0, 'laser')
        a.hit?.add(r)
      } else if (!sweeping && (a.threatened?.has(r.id) || r.brave))
        evade(r, 'locked', !!a.threatened?.has(r.id))
    }
    if (!sweeping) s.beams.push({ at: s.tick, rays: lines })
    if (!sweeping || s.tick === a.start) {
      if (heat) s.heatedUntil = s.tick + ticks(c.heatedSeconds)
      s.beam = s.tick
      s.beamX = a.x
      s.sounds.add('beam')
    }
  }
  function attack() {
    s.planted = s.planted.filter((h) => h.until > s.tick)
    s.beams = s.beams.filter((b) => s.tick - b.at < 18)
    if (s.follow && s.tick - s.follow.start >= slamTicks(s, s.follow)) {
      const next = s.follow
      s.follow = null
      strike(next)
    }
    if (s.swipe) {
      const swipe = s.swipe
      const hands = swipe.both ? [0, width] : [swipe.edge]
      for (const r of runners)
        if (r.hp && !swipe.hit.has(r)) {
          const hand = hands.find((edge) => Math.abs(r.x - swipeX(s, swipe, edge)) < 95)
          if (hand === undefined) continue
          swipe.hit.add(r)
          if (floor - r.y >= 100) evade(r, 'slam')
          else if (hurt(r, swipe.both ? c.slamDamage / 2 : c.slamDamage, 0, 'fist') && !swipe.both)
            r.shove = hand === 0 ? 30 : -30
        }
      if (s.tick - swipe.start >= travelTicks) {
        s.swipe = null
        s.sounds.add('slam')
      }
    }
    for (const beam of s.repeat) if (s.tick - beam.start >= windTicks(s, beam)) fireBeam(beam)
    s.repeat = s.repeat.filter((b) => s.tick - b.start < windTicks(s, b))
    const a = s.action
    if (!a) return
    if (a.kind === 'gun' && s.tick >= shotAt) {
      const price = gunCost(c.gunCost, a.mode)
      s.energy -= price
      shootGun(s, a)
      shotAt = nextFire(shotAt, a.mode === 'shotgun' ? 2 : c.gunShotsPerSecond)
      if (s.energy < price) {
        releaseGun()
        warn('Press again')
      }
    }
    if (a.kind === 'blast' && s.tick - a.start >= ticks(c.blastHoldSeconds)) {
      if (a.mode === 'sweep') {
        command('release', a.x)
        return
      }
    }
    if (a.kind === 'locked' && s.tick - a.start >= windTicks(s, a)) {
      if (a.mode === 'sweep') {
        a.kind = 'sweeping'
        a.start = s.tick
        a.hit = new Set()
        fireBeam(a)
      } else {
        if (a.mode === 'repeatBeam')
          s.repeat.push({ kind: 'locked', x: a.x, start: s.tick + 2 * hz - ticks(c.blastWarningSeconds) })
        fireBeam(a)
        s.action = null
      }
    } else if (a.kind === 'sweeping') {
      if (s.tick - a.start >= sweepTicks) s.action = null
      else {
        a.x += clamp((a.steer ?? a.x) - a.x, -9, 9)
        fireBeam(a)
      }
    }
    if (a.kind === 'slam') {
      if (a.hold && s.tick - a.start >= 2 * hz) command('release', a.x)
      if (!a.hold && s.tick - a.start >= slamTicks(s, a)) {
        strike(a)
        s.action = null
      }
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
    if (stillTime(s)) {
      for (const b of s.blobs) if (b.lands >= s.tick) b.lands++
      return
    }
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
      if (w.delay) {
        w.delay--
        return true
      }
      w.x += (w.direction * c.waveSpeed * (w.speed ?? 1)) / hz
      if (w.bounce && (w.x < 0 || w.x > width)) {
        w.bounce = false
        w.direction *= -1
        w.x = clamp(w.x, 0, width)
        w.hit.clear()
      }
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
              changeIq(r, r.bonus, 'Hurdle Scholar')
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
      if (b.held) {
        s.shots.push(b)
        continue
      }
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

      if (!fly(s, b) || blocked(s, b.x, b.y)) continue
      if (b.human && b.y <= targetY) {
        if (active(s, 'decoy') && falseEyes(s).some((x) => Math.abs(x - b.x) < 68)) {
          if (boss.hp) s.boss.hp = Math.min(s.maxHp, boss.hp + b.damage)
          continue
        }
        const spot = targets.find((x) => Math.abs(x - b.x) <= c.weakSpotWidth / 2)
        if (active(s, 'hostage') && spot === hostageX(s) && s.spell?.target?.hp) {
          hurt(s.spell.target, Math.min(5, b.damage))
          continue
        }
        const weak = spot !== undefined
        if (b.owner && !b.extra) onHit(b.owner, b, spot)

        const alive = boss.hp > 0
        damageBoss(b.owner, b.damage * (weak ? c.weakSpotMultiplier : 1))
        if (alive && !boss.hp && weak && b.owner) changeIq(b.owner, 5, 'Killing Blow')
        s.hit = s.tick
        s.impactX = b.x
        continue
      }
      if (!b.human) {
        // Check the full standing silhouette, including low shots at the edges.
        const r = runners.find(
          (r) =>
            r !== b.source &&
            r.hp &&
            Math.hypot(r.x - b.x, clamp(b.y, r.y - 75, r.y - runnerRadius) - b.y) <=
              runnerRadius + (b.giant ? 42 : 8),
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
          if (b.mode === 'suppress') r.shove = Math.sign(b.vx || 1) * 12
          if (b.mode === 'turret' && r.hp) {
            if (r.turretUntil <= s.tick) r.turretAt = s.tick + 24
            r.turretUntil = s.tick + 2 * hz
          }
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
  function updateTeams() {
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
  }
  function step() {
    if (s.winner) return
    s.tick++
    const rate = (c.energyPerSecond * boss.haste) / hz,
      charging =
        s.action?.kind === 'blast' &&
        s.action.mode === 'patience' &&
        s.tick - s.action.start >= ticks(c.blastHoldSeconds),
      threshold = (s.maxEnergy * c.boostBelowPercent) / 100
    // Split a tick at the recharge boundary so a fractional step cannot overcharge.
    const boost = Math.min(rate, Math.max(0, threshold - s.energy) / c.boostMultiplier)
    const recharge = rate + boost * (c.boostMultiplier - 1)
    if (charging && s.action) {
      // Reserve the shot price. Spend regeneration first, then any energy above it.
      const drain = Math.min(s.energy - c.blastCost + recharge, 12 / hz)
      s.energy = Math.min(s.maxEnergy, Math.max(c.blastCost, s.energy + recharge - drain))
      s.action.charge = (s.action.charge ?? 0) + drain / 12
    } else s.energy = Math.min(s.maxEnergy, s.energy + recharge)
    if (Math.abs(s.energy - threshold) < 1e-8) s.energy = threshold
    if (s.energy > s.maxEnergy - 1e-8) s.energy = s.maxEnergy
    // All shots use the same tick’s positions, regardless of seat order.
    for (const r of runners)
      if (r.hp && r.expiry && s.tick >= r.expiry) {
        r.hp = 0
        die(r)
        s.sounds.add('out')
      }
    remember(s)
    const before = runners.map((r) => r.x)
    for (const r of runners) if (r.hp) move(r)
    spellStep(s, hurt)
    for (const [i, r] of runners.entries()) if (r.hp) fence(s, r, before[i])
    updateTeams()
    turrets(s)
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

    // All hits in a tick are simultaneous. Break a first-death tie independently of seat order.
    if (firstDeaths?.length) {
      const index = firstDeaths.length === 1 ? 0 : Math.floor(round.random() * firstDeaths.length)
      changeIq(firstDeaths[index], -10, 'First to die')
      firstDeaths = undefined
    }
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
      modes: r ? undefined : modes.map((m) => m.id),
      spell: s.spell?.id,
      cue:
        spellHint(s, r) ??
        (r && s.action?.kind === 'slam' && ['clap', 'backhand'].includes(s.action.mode ?? '')
          ? 'Jump the sweep!'
          : undefined),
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
      waves: r ? s.waves.filter((w) => !w.delay).map((w) => w.x) : undefined,
    }
  }
  return { state: s, actors, step, frame, clear, input }
}
