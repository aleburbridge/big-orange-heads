import type { Round, Side } from '../../types'
import { genieScale, moveOnIce, reach, snowballRadius, spawn } from './ice'
import { record } from '../shared'

export const hz = 60
export const endingTicks = 2 * hz
export function knockback(seconds: number) {
  return seconds <= 30 ? 1 + seconds / 15 : Math.min(11, 3 + ((seconds - 30) * 8) / 30)
}
type Point = { x: number; y: number }
type Ball = Point & { dx: number; dy: number; genie: boolean; power: number }
export type Cue = 'fire_bdn' | 'impact_bdn' | 'GuiPenguinDeath'
export type Frame = ReturnType<ReturnType<typeof createMatch>['frame']>
export type Penguin = Frame['players'][number]

const axis = (n: unknown): n is number => typeof n === 'number' && Math.abs(n) <= 1
const neutral = () => ({ strafe: 0, forward: 0, fire: false })

export function createMatch(round: Pick<Round, 'options' | 'genieId' | 'players' | 'random'>) {
  const config = round.options.minigames.penguins
  const limit = Math.round(config.durationSeconds * hz)
  // Round the half interval once so the ratio stays exact on the simulation clock.
  const quick = Math.round((config.reloadSeconds * hz) / 2)
  // Freeze the team bonus at the start, just like Strength.
  const humanCount = round.players.length - 1
  const humanPower = (90 - 10 * humanCount) / 100
  let human = 0
  const seats = round.players.map(({ id, name, stats }, index) => {
    const genie = id === round.genieId
    return {
      id,
      name,
      ...spawn(genie ? undefined : human++, humanCount),
      genie,
      skin: genie ? 0 : 1 + ((human - 1) % 3),
      index,
      power: (genie ? 1 : humanPower) * (1 + (stats.strength * config.knockbackPercentPerStrength) / 100),
      reload: quick * (genie ? 1 : 2),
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
  const cues = new Set<Cue>()
  const state = { tick: 0, ending: 0, winner: undefined as Side | undefined, summary: '', seats, balls, cues }
  function reset(p: Seat) {
    p.epoch++
    p.seq = 0
    p.control = neutral()
  }
  function shoot(p: Seat) {
    if (state.tick - p.shot < p.reload) return
    p.shot = state.tick
    balls.push({ x: p.x, y: p.y, dx: Math.sin(p.yaw), dy: -Math.cos(p.yaw), genie: p.genie, power: p.power })
    cues.add('fire_bdn')
  }
  function input(id: string, data: unknown) {
    const p = seats.find((p) => p.id === id)
    if (!p || p.out || state.winner || !record(data) || data.epoch !== p.epoch) return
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
  function travel(b: Ball) {
    const distance = 20 / hz
    let nearest = Infinity
    let victim: Seat | undefined
    for (const p of seats) {
      if (p.out || p.genie === b.genie) continue
      const x = p.x - b.x,
        y = p.y - b.y
      const along = x * b.dx + y * b.dy
      const radius = 0.6 * (p.genie ? genieScale : 1) + snowballRadius
      const chord = radius ** 2 - (x * b.dy - y * b.dx) ** 2
      if (chord < 0) continue
      const half = Math.sqrt(chord)
      if (along + half < 0 || along - half > distance || along - half >= nearest) continue
      nearest = along - half
      victim = p
    }
    if (victim) {
      const impulse = 18 * b.power * knockback(state.tick / hz)
      victim.vx += b.dx * impulse
      victim.vy += b.dy * impulse
      victim.hit = state.tick
      cues.add('impact_bdn')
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
    for (const p of seats) if (!p.out && p.control.fire) shoot(p)
    for (let i = balls.length - 1; i >= 0; i--) if (!travel(balls[i])) balls.splice(i, 1)
    for (const p of seats) {
      if (p.out) continue
      const { strafe, forward } = p.control
      const speed = 4.6 / Math.max(1, Math.hypot(strafe, forward))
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
        p.out = state.tick
        reset(p)
        cues.add('GuiPenguinDeath')
      }
    }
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
  function frame(self?: Seat) {
    return {
      tick: state.tick,
      ending: state.ending,
      limit,
      winner: state.winner,
      summary: state.summary,
      self: self?.index,
      epoch: self?.epoch ?? 0,
      reload: self?.reload ?? 0,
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
      balls: balls.map(({ x, y, genie, dx, dy }) => ({
        x,
        y,
        genie,
        // Short motion streaks on the host help spectators track distant throws.
        tail: self ? undefined : { x: x - 1.25 * dx, y: y - 1.25 * dy },
      })),
    }
  }
  return { state, step, input, reset, frame }
}
