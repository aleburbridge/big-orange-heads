import { it, expect } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { battle } from './match'
import { floor, hz, runnerRadius, targetY, ticks, width } from './rules'

function setup(
  count = 3,
  overrides: Partial<typeof defaults.minigames.heartAttack> = {},
  cards: string[][] = [],
  iq = 100,
  twist = 'classic',
) {
  const options = structuredClone(defaults)
  Object.assign(options.minigames.heartAttack, overrides)
  const players = Array.from({ length: count + 1 }, (_, i) => ({
    id: String(i),
    name: 'Player ' + i,
    hasOrangeHead: false,
    iq,
    wishIds: cards[i] ?? [],
  }))
  const changes: [string, number][] = []
  const game = battle({
    players,
    genieId: '0',
    random: () => 0.5,
    twist,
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
it.each(['classic', 'storm', 'laser'])('moves the weak spots from both eyes to the heart in %s', (twist) => {
  expect(setup(2).s.maxHp).toBe(1200)
  const { s, step, game, r } = setup(7, {}, [[], ['hybrid']], 100, twist)
  expect(s.maxHp).toBe(4200)
  const threshold = (s.maxHp * s.c.heartPercent) / 100
  s.boss.hp = threshold + 1
  function volley(...xs: number[]) {
    const before = s.boss.hp
    for (const x of xs) s.shots.push({ human: true, x, y: targetY + 1, vx: 0, vy: -600, damage: r.power })
    step(1)
    return before - s.boss.hp
  }
  expect(game.frame(r).weakSpots).toEqual([375, 1225])
  // Crossing the threshold does not change the other hits in the same tick.
  expect(volley(375, 800, 1225)).toBeCloseTo(1.07 * (4 + 1 + 4))
  expect(s.opened).toBe(1)
  expect(game.frame(r).weakSpots).toEqual([800])
  expect(volley(375, 1225)).toBeCloseTo(1.07 * 2)
  expect(volley(800)).toBeCloseTo(1.07 * 4)
  expect(s.opened).toBe(1)
})
it.each([true, false])('awards the humans simultaneous lethal shots in either order (%s)', (reverse) => {
  const { s, r, step } = setup(3)
  s.boss.hp = 4
  r.hp = 5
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
  const { s, step, run, press, r } = setup(3, {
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
  const { run, press, r, step, s } = setup(3, { initialEnergy: 40 })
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
  const { s, press, step, run, r } = setup(3, { initialEnergy: 100, runnerHealth: 75 })
  for (const p of s.runners) p.x = width / 2
  press('blast')
  step(18)
  press('release')
  step(24)
  expect(s.winner).toBe('genie')
  expect(s.runners.map((p) => p.hp)).toEqual([0, 0, 0])
  expect(s.runners.map((p) => p.iq)).toEqual([95, 85, 95])
  run(true)
  step(60)
  expect(r.ammo).toBe(30)
  expect(s.tick).toBe(42)
})
it('accepts new fire after cancellation but ignores stale aim samples after release', () => {
  const { game, press, step, s } = setup(3, { initialEnergy: 100 })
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
  const { run, step, r } = setup(7, { shotsPerSecond: 17 })
  run(true)
  step(60)
  expect(r.ammo).toBe(13)
})

it('charges a direct fist hit and the first death, sparing wave hits and subsequent deaths', () => {
  const { s, r, press, step, changes } = setup(3, { initialEnergy: 100, runnerHealth: 20 })
  r.x = 100
  press('left')
  step(180)
  expect(s.winner).toBe('genie')
  expect(changes).toEqual([
    ['1', -20],
    ['1', -10],
  ])
  expect(r.iq).toBe(70)
})
it.each([375, 800, 1225])('only pays the owner of the killing weak-spot shot at x=%i', (x) => {
  const { s, r, step, changes } = setup()
  const shot = { human: true, x, y: targetY, vx: 0, vy: 0, damage: 1, owner: r }
  s.boss.hp = (s.maxHp * s.c.heartPercent) / 100 + 1
  s.shots.push({ ...shot, x: 375 })
  step(1)
  expect(changes).toEqual([])
  if (x !== 800) s.opened = -100
  s.boss.hp = 2
  s.shots.push({ ...shot, extra: true }, { ...shot, owner: s.runners[1] })
  step(2)
  expect(changes).toEqual([['1', 5]])
  expect(r.iq).toBe(105)
})
it('does not credit an eye hit arriving after a lethal body shot', () => {
  const { s, r, step, changes } = setup()
  s.boss.hp = 1
  for (const x of [800, 375]) s.shots.push({ human: true, x, y: targetY, vx: 0, vy: 0, damage: 1, owner: r })
  step(1)
  expect(s.winner).toBe('humans')
  expect(changes).toEqual([])
})
it('charges Stupifying Laser only to runners hit and stacks the IQ loss', () => {
  const { step, press, changes } = setup(3, { initialEnergy: 100 }, [['beam', 'beam']])
  press('blast')
  step(18)
  press('release', 0.5)
  step(25)
  expect(changes).toEqual([['2', -15]])
})
it('pays the first clean shockwave jump once per copy', () => {
  const { step, press, changes, run, r, s } = setup(3, { initialEnergy: 100 }, [[], ['jump', 'jump']])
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
it('charges Goo Blob only on a valid release and prevents jumping only inside the live puddle', () => {
  const base = setup(2, { initialEnergy: 100 })
  base.press('goo')
  expect(base.s.action).toBeNull()
  const { s, r, game, press, step, run } = setup(3, { initialEnergy: 100 }, [['goo']])
  press('goo')
  press('release')
  press('goo')
  step(19)
  game.clear(s.boss)
  press('release')
  expect(s.blobs).toHaveLength(0)
  expect(s.energy).toBe(100)
  press('goo')
  step(18)
  press('release', 0.25)
  expect(s.energy).toBe(70)
  s.runners[1].x = r.x + 100
  step(ticks(s.c.gooFlightSeconds))
  expect(s.runners.map((p) => p.hp)).toEqual([95, 95, 100])
  run(false, true, 1)
  expect(r.jumping).toBe(-1)
  step(20)
  run(false, true)
  expect(r.jumping).toBe(s.tick)
  step(3 * hz - 21)
  expect(game.frame(s.runners[1]).stuck).toBe(true)
  step(1)
  expect(game.frame(s.runners[1]).stuck).toBe(false)
  expect(s.runners[1].hp).toBe(95)
})
it.each(['classic', 'storm', 'laser'])(
  'halves laser cost and damage, preserves IQ hits and stacks heat in %s',
  (twist) => {
    const { s, step, press, changes, game } = setup(
      3,
      { initialEnergy: 100 },
      [['efficient', 'beam', 'heated', 'heated']],
      100,
      twist,
    )
    press('blast')
    step(18)
    press('release')
    expect(s.energy).toBe(50)
    expect(game.frame(s.boss).heated).toBe(false)
    step(24)
    const target = s.runners[1]
    expect(target.hp).toBe(62.5)
    expect(changes).toEqual([['2', -10]])
    expect(game.frame(s.boss).heated).toBe(true)
    press('gun')
    step(1)
    press('release')
    step(30)
    expect(target.hp).toBe(57.5)
    expect(game.frame(target).burning).toBe(true)
    step(120)
    expect(target.hp).toBe(49.5)
    expect(game.frame(target).burning).toBe(false)
    step(90)
    press('gun')
    step(1)
    expect(s.shots[0].hot).toBe(false)
  },
)
it('caps reserves at 150 and refreshes a two-step slam discount on either side for three seconds', () => {
  const { s, step, press, game } = setup(7, {}, [['reserves', 'rhythm']])
  step(20 * hz)
  expect(s.energy).toBe(150)
  for (const [i, cost] of [40, 20, 10, 10].entries()) {
    const before = s.energy
    expect(game.frame(s.boss).slamCost).toBe(cost)
    press(i % 2 ? 'right' : 'left')
    expect(s.energy).toBeCloseTo(before - cost)
    step(hz)
  }
  step(2 * hz - 1)
  expect(game.frame(s.boss).slamCost).toBe(10)
  step(1)
  expect(game.frame(s.boss).slamCost).toBe(40)
})
it.each([-1, 1])('requires a pair of fresh taps in direction %i to dash', (dir) => {
  const { r, run, s, step, game } = setup(2, {}, [[], ['dash']])
  const tap = () => {
    run(false, false, dir)
    run(false)
  }
  const start = r.x
  tap()
  game.clear(r)
  tap()
  step(hz)
  tap()
  expect(r.x).toBe(start)
  tap()
  step(ticks(s.c.dashSeconds) + 1)
  expect(r.x).toBeCloseTo(start + dir * s.c.dashDistance)
})
it('stacks stone damage in half-second steps and replaces it with air damage while jumping higher', () => {
  const { s, r, step, run, game } = setup(3, {}, [[], ['helium', 'air', 'air', 'stone', 'stone']])
  step(29)
  expect(game.frame(r).bonus).toBe(0)
  step(1)
  expect(game.frame(r).bonus).toBe(10)
  step(300)
  run(true)
  step(1)
  expect(s.shots[0].damage).toBe(2)
  run(false, false, 1)
  step(1)
  expect(game.frame(r).bonus).toBe(0)
  run(true, true)
  step(6)
  expect(s.shots.at(-1)?.damage).toBe(1.5)
  step(17)
  expect(floor - r.y).toBeCloseTo(s.c.jumpHeight * 1.5, 0)
  step(35)
  expect(game.frame(r).bonus).toBe(0)
})
it('recomputes Dumb Strength when the laser lowers IQ, with a minimum of five percent per copy', () => {
  const { s, r, game, step, press, run } = setup(3, { initialEnergy: 100 }, [['beam'], ['dumb', 'dumb']], 75)
  expect(game.frame(r).bonus).toBe(10)
  r.x = width / 2
  press('blast')
  step(18)
  press('release')
  step(24)
  run(true)
  step(1)
  expect(s.shots[0].damage).toBeCloseTo(1.3)
  expect(game.frame(s.runners[1]).bonus).toBe(0)
})
it('pierces 80% of combined resistance on bullets alone, including when heated', () => {
  const { s, press, step } = setup(3, { initialEnergy: 100 }, [
    ['pierce', 'heated'],
    [],
    ['shield', 'hybrid'],
  ])
  const target = s.runners[1],
    guard = 0.85 * 0.93
  press('blast')
  step(18)
  press('release')
  step(24)
  expect(target.hp).toBeCloseTo(100 - 75 * guard)
  press('gun')
  step(1)
  press('release')
  step(30)
  const afterShot = 100 - 75 * guard - 5 * (1 - (1 - guard) * 0.2)
  expect(target.hp).toBeCloseTo(afterShot)
  step(120)
  expect(target.hp).toBeCloseTo(afterShot - 4 * guard)
})
it('stacks Human Warmth by copy, not by teammate, only while alive and grounded', () => {
  const { game, r, s, run, step } = setup(3, {}, [[], ['warmth', 'warmth']])
  const [, a, b] = s.runners
  expect(game.frame(r).bonus).toBe(0)
  a.x = b.x = r.x
  expect(game.frame(a).bonus).toBe(0)
  expect(game.frame(r).bonus).toBe(100)
  run(true)
  step(1)
  expect(s.shots[0].damage).toBe(2)
  a.hp = 0
  b.jumping = s.tick
  step(1)
  expect(game.frame(r).bonus).toBe(0)
  expect(s.shots[0].damage).toBe(2)
  step(ticks(s.c.jumpSeconds))
  expect(game.frame(r).bonus).toBe(100)
  run(true, true)
  step(1)
  expect(game.frame(r).bonus).toBe(0)
})
it('checks moving runners for Human Warmth after everyone moves, before firing', () => {
  const { game, r, s, run, step } = setup(2, {}, [[], ['warmth'], ['warmth']])
  const other = s.runners[1]
  other.x = r.x + 2 * runnerRadius + 12
  run(true, false, 1)
  game.input(other.id, { epoch: 0, seq: 1, type: 'run', move: -1, fire: true, jump: false })
  step(1)
  expect(s.shots.map((shot) => shot.damage)).toEqual([1.5, 1.5])
  expect(game.frame(r).bonus).toBe(50)
  step(9)
  expect(game.frame(r).bonus).toBe(0)
})
