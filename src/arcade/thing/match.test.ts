import { expect, it } from 'vitest'
import { createArena } from './match'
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
it('returns each offscreen player ahead of the Genie after three seconds', () => {
  const {
    hero,
    zombies: [a, b],
    step,
    advance,
    input,
  } = game()
  a.x = hero.x - 17
  step()
  expect(a.back).toBe(181)
  advance(20)
  b.x = hero.x - 17
  advance(159)
  expect(a.back).toBe(181)
  step()
  expect(a.back).toBe(0)
  expect(a.x).toBeGreaterThan(hero.x)
  expect(b.back).toBe(202)
  input(a.id, right)
  expect(a.control.move).toBe(0)
})
it('kills with gunfire, waits for respawn and never hits through a wall', () => {
  const {
    hero,
    zombies: [z],
    state,
    advance,
    input,
  } = game()
  Object.assign(z, { x: hero.x + 3, y: hero.y })
  input(hero.id, { ...right, move: 0, ax: 1 })
  advance(40)
  expect(z.back).toBeGreaterThan(state.tick)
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
  const { state, hero, input, step } = game()
  for (const gun of [2, 1]) {
    const cache = state.pickups.find((p) => p.gun === gun)!
    Object.assign(hero, { x: cache.x, y: cache.y })
    step()
    expect(state.gun).toBe(gun)
  }
  state.ammo = 1
  input(hero.id, { ...right, move: 0, ay: -1 })
  step()
  expect(state.gun).toBe(0)
  expect(state.bullets.length).toBe(7)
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
