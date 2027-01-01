import { it, expect } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { battle } from './match'
import { floor, hz, targetY, width } from './rules'

function setup(
  count = 3,
  power = 0,
  overrides: Partial<typeof defaults.minigames.heartAttack> = {},
  cards: string[][] = [],
) {
  const options = structuredClone(defaults)
  Object.assign(options.minigames.heartAttack, overrides)
  const players = Array.from({ length: count + 1 }, (_, i) => ({
    id: String(i),
    name: 'Player ' + i,
    hasOrangeHead: false,
    iq: 100,
    wishIds: cards[i] ?? (power ? ['power'] : []),
  }))
  const changes: [string, number][] = []
  const game = battle({
    players,
    genieId: '0',
    twist: 'classic',
    adjustIq: (id, d) => {
      changes.push([id, d])
    },
    options,
  })
  let seq = 0
  const s = game.state
  function press(type: string, aim = 0.5) {
    game.input('0', { epoch: s.boss.epoch, seq: ++seq, type, aim })
  }
  function run(fire: boolean, jump = false, move = 0) {
    game.input('1', { epoch: s.runners[0].epoch, seq: ++seq, type: 'run', move, fire, jump })
  }
  function step(n: number) {
    for (let i = 0; i < n; i++) game.step()
  }
  return { changes, s, game, press, run, step, r: s.runners[0] }
}
it('starts empty, reaches the spark threshold in two seconds and fills in eight', () => {
  const { step, s } = setup()
  expect(s.energy).toBe(0)
  step(119)
  expect(s.energy).toBeLessThan(40)
  step(1)
  expect(s.energy).toBe(40)
  step(60)
  expect(s.energy).toBeCloseTo(50)
  step(300)
  expect(s.energy).toBe(100)
})
it('cancels a short press, arms exactly on time and locks the final release direction', () => {
  const { step, press, s, game } = setup()
  step(480)
  press('blast')
  expect(s.action?.kind).toBe('blast')
  step(17)
  press('release')
  expect(game.frame(s.boss).error).toBe('Hold to aim')
  expect(s.energy).toBe(100)
  press('blast')
  press('aim', 0.3)
  step(18)
  expect(game.frame(s.boss).ready).toBe(true)
  press('release', 0.5)
  press('aim', 0)
  step(23)
  expect(s.runners[1].hp).toBe(100)
  expect(s.action?.x).toBe(800)
  step(1)
  expect(s.runners[1].hp).toBe(25)
  expect(s.energy).toBeCloseTo(8)
})
it('requires a fresh press after depletion, and rejects competing attacks', () => {
  const { step, press, s } = setup()
  step(480)
  press('gun', 0)
  press('right')
  step(120)
  expect(s.action?.kind).toBe('gun')
  expect(s.energy).toBeCloseTo(40, 0)
  step(140)
  expect(s.action).toBeNull()
  const last = s.gun
  step(120)
  expect(s.gun).toBe(last)
  press('gun')
  step(1)
  expect(s.gun).toBe(s.tick)
})
it('lets runners clear a wave once, and the Genie shoot as it travels', () => {
  const { step, press, s, run, r } = setup()
  r.x = 180
  step(480)
  press('left')
  step(35)
  expect(r.hp).toBe(100)
  step(1)
  expect(r.hp).toBe(60)
  press('gun', 1)
  step(1)
  expect(s.waves.length).toBe(1)
  expect(s.action?.kind).toBe('gun')
  press('release')
  step(30)
  expect(r.hp).toBe(60)
  run(false, true)
  step(15)
  expect(r.y).toBeLessThan(floor)
  run(false, true)
  step(32)
  expect(r.y).toBe(floor)
  step(50)
  expect(s.runners[1].hp).toBe(80)
})
it('charges exactly one magazine and reloads only on empty, including while jumping', () => {
  const { step, run, r } = setup()
  run(true)
  step(7)
  expect(r.ammo).toBe(28)
  run(false, true, 1)
  step(60)
  expect(r.ammo).toBe(28)
  expect(r.x).toBe(880)
  run(true)
  step(163)
  expect(r.ammo).toBe(0)
  run(false)
  step(179)
  expect(r.ammo).toBe(0)
  step(1)
  expect(r.ammo).toBe(30)
})
it('scales with the roster and applies Heartbreaker to all three weak spots', () => {
  expect(setup(2).s.maxHp).toBe(1200)
  const { s, step } = setup(7, 20)
  expect(s.maxHp).toBe(4200)
  s.boss.hp = 1051
  const hit = (x: number) => {
    s.shots.push({ human: true, x, y: targetY + 1, vx: 0, vy: -600, damage: s.runners[0].power })
    step(1)
  }
  hit(800)
  expect(s.boss.hp).toBeCloseTo(1049.8)
  expect(s.opened).toBe(1)
  for (const x of [375, 800, 1225]) hit(x)
  expect(s.boss.hp).toBeCloseTo(1035.4)
  expect(s.opened).toBe(1)
})
it.each([true, false])('awards the humans simultaneous lethal shots in either order (%s)', (reverse) => {
  const { s, r, step } = setup(3, 20)
  s.boss.hp = 4.8
  r.hp = 6
  for (const p of s.runners.slice(1)) p.hp = 0
  s.shots.push(
    { x: 375, y: targetY, vx: 0, vy: 0, damage: r.power, human: true },
    { x: r.x, y: floor - 49, vx: 0, vy: 0, damage: 5, human: false },
  )
  if (reverse) s.shots.reverse()
  step(2)
  expect(s.winner).toBe('humans')
  expect(r.hp).toBe(0)
  expect(s.tick).toBe(1)
})
it('clears held controls on pause and rejects stale, illegal and malformed inputs', () => {
  const { game, run, press, r, s, step } = setup()
  step(hz * 8)
  press('blast')
  run(true, false, 1)
  step(20)
  for (const p of game.actors) game.clear(p)
  game.input('0', { type: 'release', aim: 0.5, epoch: 0, seq: 8 })
  game.input('0', { type: 'gun', aim: Infinity, epoch: 1, seq: 9 })
  game.input('1', { type: 'right', aim: 0, epoch: 1, seq: 9 })
  game.input('1', { type: 'run', move: 1, fire: true, jump: true, epoch: 0, seq: 10 })
  step(20)
  expect(r.move).toBe(0)
  expect(r.fire).toBe(false)
  expect(s.action).toBeNull()
  expect(s.energy).toBe(100)
  press('left')
  game.clear(s.boss)
  step(36)
  expect(s.waves[0].x).toBeLessThan(width / 2)
})
it('respects custom timings, ammo, health and costs', () => {
  const { s, step, run, press, r } = setup(3, 0, {
    slamWarningSeconds: 0.5,
    slamCost: 20,
    reloadSeconds: 0.5,
    magazine: 1,
    runnerHealth: 80,
  })
  expect(r.hp).toBe(80)
  run(true)
  step(1)
  run(false)
  step(29)
  expect(r.ammo).toBe(0)
  step(30)
  expect(r.ammo).toBe(1)
  press('left')
  step(30)
  expect(s.waves).toHaveLength(1)
  expect(s.energy).toBeCloseTo(10)
})
it('allows a single well-timed jump over a wave but no second jump in flight', () => {
  const { run, press, r, step, s } = setup(3, 0, { initialEnergy: 40 })
  r.x = 330
  press('left')
  step(36)
  run(false, true)
  step(25)
  run(false, true)
  step(22)
  expect(r.y).toBe(floor)
  expect(r.hp).toBe(100)
  expect(s.waves[0].x).toBeGreaterThan(r.x)
})
it('resolves the last runner’s elimination once and takes no more controls', () => {
  const { s, press, step, run, r } = setup(3, 20, { initialEnergy: 100, runnerHealth: 90 })
  for (const p of s.runners) p.x = width / 2
  press('blast')
  step(18)
  press('release')
  step(24)
  expect(s.winner).toBe('genie')
  expect(s.runners.map((p) => p.hp)).toEqual([0, 0, 0])
  run(true)
  step(60)
  expect(r.ammo).toBe(30)
  expect(s.tick).toBe(42)
})
it('accepts new fire after cancellation but ignores stale aim samples after release', () => {
  const { game, press, step, s } = setup(3, 0, { initialEnergy: 100 })
  press('blast')
  step(60)
  press('cancel')
  expect(s.energy).toBe(100)
  press('gun')
  step(1)
  press('release')
  game.input('0', { type: 'gun', aim: 1, seq: 3, epoch: 0 })
  expect(s.action).toBeNull()
  step(40)
  expect(s.runners[1].hp).toBe(95)
})
it('keeps a configured rate that does not divide the simulation frequency', () => {
  const { run, step, r } = setup(7, 0, { shotsPerSecond: 17 })
  run(true)
  step(60)
  expect(r.ammo).toBe(13)
})

it('charges Stupid Beam only to runners hit and stacks the IQ loss', () => {
  const { step, press, changes } = setup(3, 0, { initialEnergy: 100 }, [['beam', 'beam']])
  press('blast')
  step(18)
  press('release', 0.5)
  step(25)
  expect(changes).toEqual([['2', -10]])
})
it('pays the first clean shockwave jump once per copy', () => {
  const { step, press, changes, run, r, s } = setup(3, 0, { initialEnergy: 100 }, [[], ['jump', 'jump']])
  r.x = 330
  for (let i = 0; i < 2; i++) {
    s.energy = 100
    press('left')
    step(36)
    run(false, true)
    step(90)
  }
  expect(changes).toEqual([['1', 10]])
})
