import { brainFood, copies } from '../../wishes'
import type { Round } from '../../types'
import { width, floor, type Rules } from './rules'
import { wishes } from './wishes'
export type Seat = {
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
  turretAt: number
  turretUntil: number
  shove: number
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
export type Shot = {
  x: number
  y: number
  vx: number
  vy: number
  damage: number
  human: boolean
  mode?: string
  bounces?: number
  ttl?: number
  held?: boolean
  source?: Runner
  hot?: boolean
  owner?: Runner
  extra?: boolean
  giant?: boolean
  seek?: number
  magazine?: boolean
  echo?: Runner['echo']
}
export const has = (r: Runner, id: string) => r.cards.includes(id)
export const count = (r: Runner, id: string) => copies(r.cards, id)

const unique = new Set(
  wishes('humans')
    .filter((w) => w.unique)
    .map((w) => w.id),
)
export function combatants(round: Pick<Round, 'players' | 'genieId'>, c: Rules, maxHp: number) {
  const seats = round.players.map(({ id, name, wishIds, face }, index) => ({
    face,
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
  const capacity = (ids: readonly string[]) => (ids.includes('saw') ? 10 : c.magazine)
  const runners: Runner[] = seats
    .filter((p) => p !== boss)
    .map((p, i, all) => {
      const { iq, wishIds } = round.players[p.index]
      return {
        ...p,
        turretAt: 0,
        turretUntil: 0,
        shove: 0,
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
        takeoff: floor,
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
        contacts: new Map<Runner, number>(),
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
  function resetBelt(r: Runner) {
    r.capacity = capacity(r.cards)
    r.ammo = Math.min(r.ammo, r.capacity)
  }
  function inherit(p: Runner, id: string) {
    if (unique.has(id) && has(p, id)) return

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
  function donate(r: Runner) {
    const alive = runners.filter((p) => p.hp && r !== p)
    const originals = round.players[r.index].wishIds.filter(
      (id) => id !== 'donor' && id !== 'nakama' && id !== brainFood.id,
    )
    if (has(r, 'donor') && alive.length) {
      const distance = (p: Runner) => Math.hypot(p.x - r.x, p.y - r.y)
      const recipient = alive.reduce((a, b) => (distance(a) <= distance(b) ? a : b))
      for (const id of originals) inherit(recipient, id)
    } else
      for (const p of alive)
        if (has(p, 'donor')) {
          const id = originals.find((id) => !unique.has(id) || !has(p, id))
          if (id) inherit(p, id)
        }
  }
  return { runners, boss, capacity, resetBelt, donate }
}
