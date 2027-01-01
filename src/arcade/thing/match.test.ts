import { expect, it } from 'vitest'
import { createArena, endingTicks, guns } from './match'
import { casingSounds, createEffects, hits } from './effects'
import defaults from '../../../spec/big-orange-heads-options.json'
import { cards, clear, distance, exit, packs, solid } from './world'

function game(humans = 3) {
  const players = Array.from({ length: humans + 1 }, (_, i) => ({
    id: String(i),
    name: 'Seat ' + i,
    stats: { ...defaults.startingStats, strength: i },
    hasOrangeHead: false,
  }))
  const arena = createArena({ players, genieId: '0', options: defaults, random: () => 0.3 })
  const { state: s } = arena
  function advance(ticks: number) {
    for (let i = 0; i < ticks; i++) arena.step()
  }
  return { ...arena, ...s, advance }
}
const right = { seq: 1, epoch: 0, move: 1, ax: 0, ay: 0, jump: false }

it('scales Genie health for two zombies in a three-player room', () => {
  expect(game(2).hero.hp).toBe(80)
})

it('uses clear spawns and reachable pickup surfaces on The Boiler', () => {
  const { hero, zombies, health, pickups } = game(7)
  expect(health).toBe(180)
  for (const p of zombies) {
    expect(clear(p.x, p.y)).toBe(true)
    expect(distance(hero, p)).toBeGreaterThanOrEqual(5)
  }
  for (const p of [hero, ...cards, exit, ...pickups]) {
    expect(clear(p.x, p.y), JSON.stringify(p)).toBe(true)
    expect(solid(p.x, p.y), JSON.stringify(p)).toBe(true)
  }
})
it('uses one damage clock per zombie with independent Strength multipliers', () => {
  const { hero, zombies, advance } = game()
  for (const z of zombies) Object.assign(z, { x: hero.x, y: hero.y })
  advance(60)
  expect(hero.hp).toBeCloseTo(100 - 10.1 - 10.2 - 10.3)
  advance(1)
  expect(hero.hp).toBeCloseTo(38.8)
  advance(120)
  expect(hero.hp).toBe(0)
})
it('resets controls after reconnect and rejects stale or nonfinite input', () => {
  const { input, reset, hero, advance } = game()
  input(hero.id, right)
  reset(hero)
  const x = hero.x
  input(hero.id, right)
  input(hero.id, { ...right, epoch: 1, move: NaN })
  advance(10)
  expect(hero.x).toBe(x)
  input(hero.id, { ...right, epoch: 1, seq: 3 })
  input(hero.id, { ...right, epoch: 1, seq: 2, move: -1 })
  advance(6)
  expect(hero.x).toBeCloseTo(x + 1)
})
it('keeps a walking zombie inside the visible room without eliminating it', () => {
  const {
    zombies: [z],
    input,
    advance,
  } = game()
  Object.assign(z, { x: 2, y: 51 })
  input(z.id, { ...right, move: -1 })
  advance(150)
  expect(z.x).toBeGreaterThan(1)
  expect(z.back).toBe(0)
  expect(z.hp).toBe(45)
})
it('protects new arrivals from gunfire and avoids the forward line', () => {
  const { zombies, hero, input, advance } = game(7)
  for (const z of zombies) expect(z.x < hero.x || Math.abs(z.y - hero.y) >= 2).toBe(true)
  const z = zombies[0]
  Object.assign(z, { x: hero.x + 3, y: hero.y })
  input(hero.id, { ...right, move: 0, ax: 1 })
  advance(50)
  expect(z.hp).toBe(45)
})
it('kills with gunfire, waits for respawn and never hits through a wall', () => {
  const {
    hero,
    zombies: [z],
    state,
    advance,
    input,
  } = game()
  Object.assign(z, { x: hero.x + 3, y: hero.y, protectedUntil: 0 })
  input(hero.id, { ...right, move: 0, ax: 1 })
  advance(40)
  expect(z.back).toBeGreaterThan(state.tick)
  expect(state.effects.sprites.some((p) => p.row >= 10 && p.row <= 12)).toBe(true)
  expect(state.effects.sprites.filter((p) => p.row === 3)).toHaveLength(3)
  expect(state.effects.sounds.filter((id) => hits.includes(id))).toHaveLength(3)
  input(hero.id, { ...right, seq: 2, move: 0 })
  advance(z.back - state.tick)
  expect(z.hp).toBe(45)
  expect(z.back).toBe(0)
  Object.assign(hero, { x: 21, y: 51 })
  Object.assign(z, { x: 29, y: 51 })
  input(hero.id, { ...right, move: 0, ax: 1, seq: 3 })
  advance(45)
  expect(z.hp).toBe(45)
})
it('automatically swaps guns, spends the last round and falls back to the pistol', () => {
  const { state, hero, input, step, frame } = game()
  expect(frame(hero)).toMatchObject({ maxHp: 100, capacity: 0 })
  expect(frame(state.zombies[0])).toMatchObject({ maxHp: 45 })
  for (const gun of [2, 1]) {
    const cache = state.pickups.find((p) => p.gun === gun)!
    Object.assign(hero, { x: cache.x, y: cache.y })
    step()
    expect(state.gun).toBe(gun)
    expect(frame(hero).capacity).toBe(guns[gun].ammo)
  }
  state.ammo = 1
  input(hero.id, { ...right, move: 0, ay: -1 })
  step()
  expect(state.gun).toBe(0)
  expect(state.bullets.length).toBe(7)
  expect(frame(hero).capacity).toBe(0)
  expect(state.effects.sprites.filter((p) => p.row === 2)).toHaveLength(1)
  expect(state.effects.sounds).toContain(136)
})
it('caps healing and consumes each of five packs once', () => {
  const { state, hero, step } = game()
  expect(packs).toHaveLength(5)
  Object.assign(hero, packs[0])
  step()
  hero.hp = 95
  step()
  expect(hero.hp).toBe(100)
  hero.hp = 20
  step()
  expect(hero.hp).toBe(20)
  Object.assign(hero, packs[1])
  step()
  expect(hero.hp).toBe(35)
  expect(state.pickups.filter((p) => p.gun < 0)).toHaveLength(3)
})
it('requires the card, then awards the Genie the escape once', () => {
  const { state, hero, step, advance } = game()
  Object.assign(hero, exit)
  step()
  expect(state.winner).toBeUndefined()
  Object.assign(hero, state.key)
  step()
  expect(state.hasKey).toBe(true)
  Object.assign(hero, exit)
  step()
  advance(5400)
  expect(state.winner).toBe('genie')
  expect(state.tick).toBe(3)
  expect(state.ending).toBe(endingTicks)
  expect(state.effects.sounds.filter((id) => id === 127)).toHaveLength(1)
})
it('ends at 90 seconds and awards the humans a win on timeout or death', () => {
  const { advance, state } = game()
  advance(5399)
  expect(state.winner).toBeUndefined()
  advance(1)
  expect(state.winner).toBe('humans')
  const other = game()
  other.hero.hp = 1
  Object.assign(other.zombies[0], { x: other.hero.x, y: other.hero.y })
  other.step()
  expect(other.state.winner).toBe('humans')
})

it('ejects the right brass, plays a single landing sound and clears spent shells', () => {
  const { hero } = game()
  for (const [i, row] of [0, 2, 0, 1, 1, -1].entries()) {
    const fx = createEffects()
    fx.fire(hero, 0, guns[i])
    const shell = fx.sprites.find((p) => p.row < 3)
    if (row === -1) {
      expect(shell).toBeUndefined()
      continue
    }
    expect(shell?.row).toBe(row)
    fx.step()
    expect(shell!.angle).toBeGreaterThan(0)
    expect(shell!.vy).toBeLessThan(0)
    for (let tick = 0; tick < 160; tick++) fx.step()
    expect(shell!.bounces).toBeGreaterThan(0)
    expect(shell!.gravity).toBe(0)
    expect(fx.sounds.filter((id) => casingSounds[row].includes(id))).toHaveLength(1)
    for (let tick = 0; tick < 200; tick++) fx.step()
    expect(fx.sprites).toHaveLength(0)
  }
})

it('keeps the fatal hit on screen while freezing gameplay, controls and the result', () => {
  const { state, hero, zombies, advance, input, frame, reset } = game()
  hero.hp = 1
  for (const z of zombies) Object.assign(z, { x: hero.x, y: hero.y })
  advance(1)
  const death = state.effects.sprites.find((p) => p.row === 13)
  expect(death?.age).toBe(0)
  input(hero.id, { ...right, ax: 1 })
  advance(60)
  expect(death?.age).toBe(60)
  expect(state.tick).toBe(1)
  expect(hero.control.ax).toBe(0)
  expect(state.effects.sounds.filter((id) => id === 66)).toHaveLength(1)
  reset(zombies[0])
  for (const actor of state.seats)
    expect(frame(actor)).toMatchObject({ winner: 'humans', outcome: 'Zombies caught the Genie' })
  advance(endingTicks)
  expect(state.tick).toBe(1)
  expect(state.ending).toBe(endingTicks)
})

it('keeps a short jump when newer aim input arrives before press and release', () => {
  const { hero, input, reset } = game()
  input(hero.id, { ...right, seq: 4, jumpSeq: 2, ax: 0.5 })
  expect(hero.jumpUntil).toBe(8)
  hero.jumpUntil = 0
  input(hero.id, { ...right, seq: 2, jumpSeq: 2, jump: true })
  input(hero.id, { ...right, seq: 5, jumpSeq: 2 })
  expect(hero.jumpUntil).toBe(0)
  reset(hero)
  input(hero.id, { ...right, seq: 6, jumpSeq: 2 })
  expect(hero.jumpUntil).toBe(0)
})
