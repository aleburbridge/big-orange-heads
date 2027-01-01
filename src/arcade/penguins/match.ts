import { copies } from '../../wishes'
import type { Round, Side } from '../../types'
import { genieScale, moveOnIce, reach, projectileRadius, spawn, pickups, type Weapon } from './ice'
import { record } from '../shared'

export const hz = 60
export const blastRadius = 5
export const blastTicks = 24
const fishInterval = hz / 10
const burstSize = 10
export const endingTicks = 2 * hz
export function knockback(seconds: number) {
  return seconds <= 30 ? 1 + seconds / 15 : Math.min(11, 3 + ((seconds - 30) * 8) / 30)
}
type Point = { x: number; y: number }
type Ball = Point & { dx: number; dy: number; genie: boolean; power: number; weapon?: Weapon }
export type Cue =
  | 'fire_bdn'
  | 'impact_bdn'
  | 'GuiPenguinDeath'
  | 'bonus'
  | 'fire_rafale'
  | 'impact_rafale'
  | 'impact_geante'
  | 'explosion'
export type Frame = ReturnType<ReturnType<typeof createMatch>['frame']>
export type Penguin = Frame['players'][number]

const axis = (n: unknown): n is number => typeof n === 'number' && Math.abs(n) <= 1
const neutral = () => ({ strafe: 0, forward: 0, fire: false })

export function createMatch(
  round: Pick<Round, 'options' | 'genieId' | 'players' | 'random' | 'twist' | 'adjustIq'>,
) {
  const config = round.options.minigames.penguins
  const limit = Math.round(config.durationSeconds * hz)
  // Round the half interval once so the ratio stays exact on the simulation clock.
  const quick = Math.round((config.reloadSeconds * hz) / 2)
  const humanCount = round.players.length - 1
  const humanPower = (90 - 10 * humanCount) / 100
  let human = 0
  const seats = round.players.map(({ id, name, wishIds }, index) => {
    const genie = id === round.genieId
    return {
      id,
      name,
      mask: genie ? round.players[index].mask : undefined,
      ...spawn(genie ? undefined : human++, humanCount),
      genie,
      skin: genie ? 0 : 1 + ((human - 1) % 3),
      index,
      power:
        (genie ? 1 : humanPower) *
        (1 + 0.2 * copies(wishIds, 'push') + 0.1 * copies(wishIds, 'chips')) *
        (round.twist === 'launch' ? 2 : 1),
      reload: Math.max(
        1,
        Math.round(
          quick *
            (genie ? 1 : 2) *
            0.85 ** copies(wishIds, 'reload') *
            (round.twist === 'blizzard' ? 0.5 : 1),
        ),
      ),
      range: 0.3 * copies(wishIds, 'reach'),
      pace: 1 + 0.1 * copies(wishIds, 'skate'),
      reward: 5 * copies(wishIds, 'loot'),
      weapon: undefined as Weapon | undefined,
      pickup: 0,
      powerQueued: false,
      fishLeft: 0,
      shot: -10000,
      hit: -10000,
      out: 0,
      vx: 0,
      vy: 0,
      epoch: 1,
      seq: 0,
      control: neutral(),
    }
  })
  type Seat = (typeof seats)[number]
  const balls: Ball[] = []
  const spots = pickups.map((spot) => ({ ...spot, ready: 0 }))
  const blasts: (Point & { tick: number })[] = []
  const cues = new Set<Cue>()
  const state = { tick: 0, ending: 0, winner: undefined as Side | undefined, summary: '', seats, balls, cues }
  function reset(p: Seat) {
    p.epoch++
    p.seq = 0
    p.control = neutral()
    p.powerQueued = false
  }
  function collect() {
    for (const spot of spots) {
      if (state.tick < spot.ready) continue
      let closest = Infinity
      let ties = 0
      let taker: Seat | undefined
      for (const p of seats) {
        if (p.out || p.weapon || p.fishLeft) continue
        const distance = Math.hypot(spot.x - p.x, spot.y - p.y)
        if (distance > p.range + 0.7 + 0.6 * (p.genie ? genieScale : 1) || distance > closest) continue
        if (distance < closest) ties = 0
        closest = distance
        if (++ties === 1 || round.random() < 1 / ties) taker = p
      }
      if (taker) {
        taker.weapon = spot.weapon
        if (taker.reward) round.adjustIq(taker.id, taker.reward, 'Ice Fishing')
        taker.pickup = state.tick
        spot.ready = state.tick + 10 * hz
        cues.add('bonus')
      }
    }
  }
  function launch(p: Seat, weapon?: Weapon) {
    p.shot = state.tick
    const multiplier = weapon === 'bomb' ? 3 : weapon === 'burst' ? 0.25 : weapon === 'dynamite' ? 2 : 1
    balls.push({
      x: p.x,
      y: p.y,
      dx: Math.sin(p.yaw),
      dy: -Math.cos(p.yaw),
      genie: p.genie,
      power: p.power * multiplier,
      weapon,
    })
    cues.add(weapon === 'burst' ? 'fire_rafale' : 'fire_bdn')
  }
  function shoot(p: Seat) {
    if (state.tick - p.shot < p.reload) return
    if (p.fishLeft) return
    if (!p.powerQueued) return launch(p)
    p.powerQueued = false
    launch(p, p.weapon)
    if (p.weapon === 'burst') p.fishLeft = burstSize - 1
    p.weapon = undefined
  }
  function input(id: string, data: unknown) {
    const p = seats.find((p) => p.id === id)
    if (!p || p.out || state.winner || !record(data) || data.epoch !== p.epoch) return
    // Power presses have their own identity. Newer steering packets may arrive first.
    if (data.type === 'power') {
      if (!p.weapon || data.pickup !== p.pickup || p.powerQueued) return
      p.powerQueued = true
      shoot(p)
      return
    }
    const { seq, strafe, forward, yaw, fire } = data
    if (
      typeof seq !== 'number' ||
      !Number.isSafeInteger(seq) ||
      seq <= p.seq ||
      !axis(strafe) ||
      !axis(forward) ||
      typeof yaw !== 'number' ||
      !(Math.abs(yaw) <= Math.PI) ||
      typeof fire !== 'boolean'
    )
      return
    p.seq = seq
    p.yaw = yaw
    p.control = { strafe, forward, fire }
    // A press released before the next tick still gets one legal shot.
    if (fire) shoot(p)
  }
  function hit(p: Seat, dx: number, dy: number, impulse: number) {
    p.vx += dx * impulse
    p.vy += dy * impulse
    p.hit = state.tick
  }
  function travel(b: Ball) {
    const distance = 20 / hz
    let nearest = Infinity
    let victim: Seat | undefined
    for (const p of seats) {
      if (p.out || p.genie === b.genie) continue
      const x = p.x - b.x,
        y = p.y - b.y
      const along = x * b.dx + y * b.dy
      const radius = 0.6 * (p.genie ? genieScale : 1) + projectileRadius(b)
      const chord = radius ** 2 - (x * b.dy - y * b.dx) ** 2
      if (chord < 0) continue
      const half = Math.sqrt(chord)
      if (along + half < 0 || along - half > distance || along - half >= nearest) continue
      nearest = along - half
      victim = p
    }
    if (victim) {
      const impulse = 18 * b.power * knockback(state.tick / hz)
      hit(victim, b.dx, b.dy, impulse)
      if (b.weapon === 'dynamite') {
        blasts.push({ x: victim.x, y: victim.y, tick: state.tick })
        cues.add('explosion')
        for (const p of seats) {
          if (p === victim || p.out || p.genie === b.genie) continue
          const dx = p.x - victim.x,
            dy = p.y - victim.y
          const d = Math.hypot(dx, dy)
          if (d < blastRadius) hit(p, d ? dx / d : b.dx, d ? dy / d : b.dy, impulse * (1 - d / blastRadius))
        }
      } else
        cues.add(
          b.weapon === 'bomb' ? 'impact_geante' : b.weapon === 'burst' ? 'impact_rafale' : 'impact_bdn',
        )
      return false
    }
    b.x += distance * b.dx
    b.y += distance * b.dy
    return Math.hypot(b.x, b.y) < reach + 1
  }
  function step() {
    if (state.winner) {
      state.ending = Math.min(endingTicks, state.ending + 1)
      return
    }
    state.tick++
    while (blasts.length && state.tick - blasts[0].tick >= blastTicks) blasts.shift()
    for (const p of seats) {
      if (p.out) continue
      // A single trigger press commits the burst. Steering still aims each fish.
      if (p.fishLeft && state.tick - p.shot >= fishInterval) {
        launch(p, 'burst')
        p.fishLeft--
      } else if (p.control.fire || p.powerQueued) shoot(p)
    }
    for (let i = balls.length - 1; i >= 0; i--) if (!travel(balls[i])) balls.splice(i, 1)
    for (const p of seats) {
      if (p.out) continue
      const { strafe, forward } = p.control
      const speed = (4.6 * p.pace) / Math.max(1, Math.hypot(strafe, forward))
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      const stayed = moveOnIce(
        p,
        (p.vx + speed * (strafe * c + forward * s)) / hz,
        (p.vy + speed * (strafe * s - forward * c)) / hz,
      )
      p.vx *= 0.92
      p.vy *= 0.92
      if (!stayed) {
        if (!p.genie) round.adjustIq(p.id, -5, 'Fell off the ice')
        p.weapon = undefined
        p.fishLeft = 0
        p.out = state.tick
        reset(p)
        cues.add('GuiPenguinDeath')
      }
    }
    collect()
    const genie = seats.some((p) => p.genie && !p.out)
    const humans = seats.some((p) => !p.genie && !p.out)
    if (genie && humans && state.tick < limit) return
    if (genie === humans) {
      state.winner = round.random() < 0.5 ? 'humans' : 'genie'
      state.summary = (genie ? 'Time ran out' : 'Both sides fell') + ' · decided by coin toss'
    } else {
      state.winner = genie ? 'genie' : 'humans'
      state.summary = genie ? 'All humans fell' : 'The Genie fell'
    }
  }
  function snapshot(host = false) {
    return {
      tick: state.tick,
      ending: state.ending,
      limit,
      winner: state.winner,
      summary: state.summary,
      pickups: spots.filter((s) => state.tick >= s.ready).map((s) => s.weapon),
      blasts: blasts.map((b) => ({ ...b })),
      players: seats.map(({ x, y, yaw, genie, index, name, skin, shot, hit, out, control }) => ({
        x,
        y,
        yaw,
        genie,
        index,
        name,
        skin,
        shot,
        hit,
        out,
        moving: !!(control.strafe || control.forward),
      })),
      balls: balls.map(({ x, y, genie, dx, dy, weapon }) => ({
        weapon,
        yaw: weapon ? Math.atan2(dx, -dy) : undefined,
        x,
        y,
        genie,
        // Short motion streaks on the host help spectators track distant throws.
        tail: host ? { x: x - 1.25 * dx, y: y - 1.25 * dy } : undefined,
      })),
    }
  }
  function frame(self?: Seat, arena = snapshot(!self)) {
    return {
      ...arena,
      self: self?.index,
      epoch: self?.epoch ?? 0,
      reload: self?.reload ?? 0,
      mask: self?.mask,
      weapon: self?.weapon,
      pickup: self?.pickup,
      powerQueued: self?.powerQueued,
    }
  }
  return { state, step, input, reset, frame, snapshot }
}
