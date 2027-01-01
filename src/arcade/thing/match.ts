import type { Round, Side } from '../../types'
import { createEffects } from './effects'
import { record } from '../shared'
import { cards, distance, dt, exit, move, packs, solid, spawn, start, type Point } from './world'

export const endingTicks = 168
export const guns = [
  {
    name: 'Pistol',
    cell: 0,
    ammo: 0,
    cooldown: 16,
    damage: 18,
    sound: 44,
    casing: 0,
    barrel: 49,
    port: 22,
    offset: -8,
  },
  {
    name: 'Shotgun',
    cell: 1,
    ammo: 12,
    cooldown: 34,
    damage: 15,
    sound: 136,
    casing: 2,
    barrel: 80,
    port: 37,
    offset: -10,
  },
  {
    name: 'SMG',
    cell: 4,
    ammo: 90,
    cooldown: 4,
    damage: 13,
    sound: 125,
    casing: 0,
    barrel: 57,
    port: 31,
    offset: -6,
  },
  {
    name: 'Assault rifle',
    cell: 17,
    ammo: 60,
    cooldown: 6,
    damage: 24,
    sound: 62,
    casing: 1,
    barrel: 96,
    port: 50,
    offset: -2,
  },
  {
    name: 'Sniper rifle',
    cell: 5,
    ammo: 12,
    cooldown: 36,
    damage: 100,
    sound: 62,
    casing: 1,
    barrel: 107,
    port: 60,
    offset: 1,
  },
  {
    name: 'Grenade launcher',
    cell: 15,
    ammo: 8,
    cooldown: 40,
    damage: 80,
    sound: 75,
    casing: -1,
    barrel: 104,
    port: 0,
    offset: -3,
  },
]
const caches = [
  [33, 39, 2],
  [19, 39, 1],
  [3, 33, 4],
  [24, 45, 3],
  [44, 39, 5],
  [29, 51, 1],
  [13, 50, 3],
  [18, 23, 4],
  [36, 51, 2],
  [27, 23, 5],
  [2, 45, 1],
  [43, 23, 3],
]
const idle = () => ({ move: 0, jump: false, ax: 0, ay: 0 })
type Bullet = Point & { vx: number; vy: number; gun: number; life: number }
type Setup = Pick<Round, 'players' | 'genieId' | 'options' | 'random'>

export function createArena(r: Setup) {
  const rules = r.options.minigames.thingThing
  const health = rules.genieHealth + rules.healthPerExtraHuman * (r.players.length - 4)
  const key = cards[Math.floor(r.random() * cards.length)]
  const seats = r.players.map(({ id, name, stats }, index) => ({
    id,
    name,
    index,
    genie: id === r.genieId,
    ...start,
    vy: 0,
    grounded: true,
    face: 1,
    hp: id === r.genieId ? health : rules.zombieHealth,
    damage: 1 + (stats.strength * rules.damagePercentPerStrength) / 100,
    control: idle(),
    epoch: 0,
    seq: -1,
    nextHit: 0,
    back: 0,
    protectedUntil: 0,
    hurt: 0,
    jumpUntil: 0,
  }))
  const hero = seats.find((p) => p.genie)!
  const zombies = seats.filter((p) => !p.genie)
  type Actor = typeof hero
  const pickups = [...packs.map((p) => ({ ...p, gun: -1 })), ...caches.map(([x, y, gun]) => ({ x, y, gun }))]
  const effects = createEffects()
  const state = {
    hero,
    zombies,
    seats,
    health,
    key,
    hasKey: false,
    pickups,
    gun: 0,
    ammo: 0,
    fireAt: 0,
    tick: 0,
    deadline: Math.round(rules.durationSeconds / dt),
    winner: undefined as Side | undefined,
    bullets: [] as Bullet[],
    ending: 0,
    effects,
  }

  function enter(z: Actor) {
    const side = r.random() < 0.5 ? -1 : 1
    const spot = spawn(
      hero,
      zombies.filter((p) => p !== z && !p.back),
      side,
      hero.control.ax || (hero.control.ay ? 0 : hero.face),
      hero.control.ay,
    )
    if (!spot) {
      z.back = state.tick + 1
      return
    }
    Object.assign(z, spot, {
      vy: 0,
      hp: rules.zombieHealth,
      back: 0,
      protectedUntil: state.tick + 60,
      grounded: solid(spot.x, spot.y),
      face: -side,
      nextHit: 0,
    })
  }
  for (const z of zombies) enter(z)
  function reset(p: Actor) {
    p.control = idle()
    p.seq = -1
    p.epoch++
    p.jumpUntil = 0
  }
  function remove(z: Actor) {
    reset(z)
    z.back = state.tick + Math.round(rules.respawnSeconds / dt)
    effects.sounds.push(z.index % 2 ? 148 : 153)
  }
  function input(id: string, data: unknown) {
    const p = seats.find((p) => p.id === id)
    if (!p || p.back || state.winner || !record(data) || data.epoch !== p.epoch) return
    const { seq, move, jump, jumpSeq, ax, ay } = data
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq <= p.seq || typeof jump !== 'boolean')
      return
    if (!axis(move) || !axis(ax) || !axis(ay)) return
    // A fast aim packet can overtake both a reliable press and its release.
    // Carry the most recent press forward without repeating it while held.
    if (
      jumpSeq !== undefined &&
      (typeof jumpSeq !== 'number' || !Number.isSafeInteger(jumpSeq) || jumpSeq < 0 || jumpSeq > seq)
    )
      return
    const pressed = jumpSeq === undefined ? jump && !p.control.jump : jumpSeq > 0 && jumpSeq > p.seq
    p.seq = seq
    if (pressed) p.jumpUntil = state.tick + 8
    p.control = { move, jump, ax, ay }
  }
  function shoot() {
    const { ax, ay } = hero.control
    if (Math.hypot(ax, ay) < 0.2 || state.tick < state.fireAt) return
    const angle = Math.atan2(ay, ax),
      gun = state.gun,
      weapon = guns[gun]
    state.fireAt = state.tick + weapon.cooldown
    effects.fire(hero, angle, weapon)
    const speed = gun === 5 ? 23 : gun === 4 ? 82 : 51
    for (let i = gun === 1 ? -3 : 0; i <= (gun === 1 ? 3 : 0); i++) {
      const a = angle + i * 0.076
      state.bullets.push({
        x: hero.x,
        y: hero.y - 0.9,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        gun,
        life: gun === 1 ? 12 : 55,
      })
    }
    if (gun) state.ammo--
    if (gun && state.ammo === 0) {
      state.gun = 0
      effects.sounds.push(121)
    }
  }
  function hit(z: Actor, gun: number, angle: number) {
    if (z.protectedUntil > state.tick) return
    z.hp -= guns[gun].damage * hero.damage
    z.hurt = state.tick + 7
    effects.blood({ x: z.x, y: z.y - 0.85 }, angle, z.hp <= 0)
    if (z.hp <= 0) {
      effects.fall(z, false, z.face)
      remove(z)
    }
  }
  function fly(b: Bullet) {
    const explosive = b.gun === 5
    if (explosive) b.vy += 22 * dt
    // Substeps stop fast rounds skipping bodies or narrow platforms.
    for (let i = 0; i < 5; i++) {
      b.x += (b.vx * dt) / 5
      b.y += (b.vy * dt) / 5
      const wall = solid(b.x, b.y)
      const target = zombies.find(
        (z) => !z.back && Math.abs(z.x - b.x) < 0.5 && b.y <= z.y && b.y >= z.y - 1.8,
      )
      if (!wall && !target && b.life > 0) continue
      if (explosive) {
        effects.explode(b)
        for (const z of zombies)
          if (!z.back && distance(b, { x: z.x, y: z.y - 0.8 }) <= 3.3)
            hit(z, b.gun, Math.atan2(z.y - 0.8 - b.y, z.x - b.x))
      } else if (target && !wall) hit(target, b.gun, Math.atan2(b.vy, b.vx))
      else if (wall) effects.impact(b, Math.atan2(b.vy, b.vx))
      return false
    }
    b.life--
    return true
  }
  function collect() {
    if (!state.hasKey && distance(hero, key) < 1.2) {
      state.hasKey = true
      effects.sounds.push(112)
    }
    for (const item of pickups) {
      if (distance(hero, item) > 1.1) continue
      if (item.gun < 0) {
        if (hero.hp >= health) continue
        hero.hp = Math.min(health, hero.hp + rules.healthPack)
        effects.sounds.push(137)
      } else {
        state.gun = item.gun
        state.ammo = guns[item.gun].ammo
        effects.sounds.push(95)
      }
      pickups.splice(pickups.indexOf(item), 1)
      break
    }
  }
  function step() {
    if (state.winner) {
      if (state.ending < endingTicks) {
        state.ending++
        effects.step()
        if (state.ending === 28 && state.winner === 'genie') effects.sounds.push(127)
      }
      return
    }
    state.tick++
    effects.step()
    for (const p of seats) {
      if (p.back) {
        if (state.tick >= p.back) enter(p)
        continue
      }
      const { control: c } = p
      const jump = p.jumpUntil >= state.tick && p.grounded
      if (jump) p.jumpUntil = 0
      if (c.move) p.face = Math.sign(c.move)
      const before = p.x
      move(p, c.move * (p.genie ? 10 : 10.5), jump)
      if (p.genie && p.grounded && p.x !== before && state.tick % 16 === 0) effects.footstep()
    }
    collect()
    shoot()
    state.bullets = state.bullets.filter(fly)
    for (const z of zombies) {
      if (z.back) continue
      if (state.tick >= z.nextHit && Math.abs(z.x - hero.x) < 1 && Math.abs(z.y - hero.y) < 1.6) {
        z.protectedUntil = 0
        hero.hp = Math.max(0, hero.hp - rules.contactDamage * z.damage)
        hero.hurt = state.tick + 11
        z.nextHit = state.tick + Math.round(rules.contactSeconds / dt)
        effects.blood({ x: hero.x, y: hero.y - 1 }, Math.atan2(hero.y - z.y, hero.x - z.x), !hero.hp)
        if (!hero.hp) break
      }
    }
    if (!hero.hp) {
      state.winner = 'humans'
      effects.fall(hero, true, hero.face)
      effects.sounds.push(66)
    } else if (state.hasKey && distance(hero, exit) < 1.15) {
      state.winner = 'genie'
      effects.sounds.push(139)
    } else if (state.tick >= state.deadline) {
      state.winner = 'humans'
      effects.sounds.push(51)
    }
  }
  function frame(p: Actor) {
    const target = p.genie ? (state.hasKey ? exit : key) : hero
    const closest = p.genie
      ? zombies.filter((z) => !z.back).sort((a, b) => distance(hero, a) - distance(hero, b))[0]
      : undefined
    return {
      tick: state.tick,
      winner: state.winner,
      outcome: state.winner && outcome(state),
      epoch: p.epoch,
      genie: p.genie,
      index: p.index,
      name: p.name,
      protected: p.protectedUntil > state.tick,
      hp: Math.ceil(p.hp),
      maxHp: p.genie ? health : rules.zombieHealth,
      wait: Math.max(0, p.back - state.tick),
      weapon: guns[state.gun].name,
      ammo: state.ammo,
      capacity: guns[state.gun].ammo,
      x: p.x,
      y: p.y,
      grounded: p.grounded,
      tx: target.x,
      ty: target.y,
      enemy: p.genie && closest ? { x: closest.x, y: closest.y } : undefined,
      hasKey: state.hasKey,
    }
  }
  return { state, step, input, frame, reset }
}
function axis(x: unknown): x is number {
  return typeof x === 'number' && Math.abs(x) <= 1
}
export type Arena = ReturnType<typeof createArena>
export type Frame = ReturnType<Arena['frame']>
export function outcome(s: Arena['state']): string {
  return s.winner === 'genie'
    ? 'Escaped in ' + (s.tick / 60).toFixed(1) + 's'
    : s.hero.hp
      ? 'Time ran out'
      : 'Zombies caught the Genie'
}
