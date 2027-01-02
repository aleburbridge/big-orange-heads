import { it, expect } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { fistPose } from './draw'
import { battle } from './match'
import { floor, hz, targetY, ticks, width } from './rules'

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
    random: () => 0.5,
    players,
    genieId: '0',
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

it('awards the humans simultaneous lethal shots in either order', () => {
  for (const reverse of [true, false]) {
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
  }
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
it('halves laser cost and damage, preserves IQ hits and stacks heat across twists', () => {
  for (const twist of ['classic', 'storm', 'laser']) {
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
  }
})

it('requires a pair of fresh taps in the same direction to dash', () => {
  for (const dir of [-1, 1]) {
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
  }
})

it.each([
  ['left', 0, 'classic', false],
  ['right', width, 'storm', true],
] as const)('raises only the %s hand and lands as the wave starts', (key, edge, twist, reduced) => {
  const { s, step, press, r } = setup(3, { initialEnergy: 100 }, [], 100, twist)
  const hand = (x: number = edge) => fistPose(s, x, 0, reduced)
  const idle = hand()
  const other = hand(width - edge)
  r.x = edge === 0 ? s.c.slamWidth / 2 : width - s.c.slamWidth / 2
  const warning = ticks(s.c.slamWarningSeconds)
  press(key)
  step(Math.floor(warning / 2))
  expect(hand().x).toBe(r.x)
  expect(hand().y).toBeLessThan(idle.y)
  expect(hand(width - edge)).toEqual(other)
  step(Math.ceil(warning / 2) - 1)
  expect(r.hp).toBe(s.c.runnerHealth)
  expect(s.waves).toHaveLength(0)
  const falling = hand()
  step(1)
  expect(hand().y).toBeGreaterThan(falling.y)
  expect(hand().impact).toBe(1)
  expect(s.waves).toHaveLength(1)
  expect(r.hp).toBe(s.c.runnerHealth - s.c.slamDamage)
  const landed = hand()
  press(key)
  expect(hand()).toEqual(landed)
  step(Math.floor(warning / 2))
  expect(hand().y).toBeLessThan(idle.y)
  step(warning)
  expect(hand().y).toBeLessThan(landed.y)
  step(24)
  expect(hand()).toEqual(idle)
})

it('charges the displayed slam cost and resets Slam Rhythm after three seconds', () => {
  const { game, s, press, step } = setup(3, { initialEnergy: 100 }, [['rhythm']])
  for (const [side, cost] of [
    ['left', 20],
    ['right', 10],
    ['left', 5],
  ] as const) {
    const before = s.energy
    expect(game.frame(s.boss).slamCost).toBe(cost)
    press(side)
    expect(s.energy).toBeCloseTo(before - cost)
    step(ticks(s.c.slamWarningSeconds))
  }
  step(3 * hz - ticks(s.c.slamWarningSeconds))
  expect(game.frame(s.boss).slamCost).toBe(20)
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

it('only pays the owner of a killing weak-spot shot, excluding hits after lethal damage', () => {
  for (const x of [375, 800, 1225]) {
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
  }
  const { s, r, step, changes } = setup()
  s.boss.hp = 1
  for (const x of [800, 375]) s.shots.push({ human: true, x, y: targetY, vx: 0, vy: 0, damage: 1, owner: r })
  step(1)
  expect(s.winner).toBe('humans')
  expect(changes).toEqual([])
})

it('fires for 1.25 base damage and deals 5 damage on an eye', () => {
  const { r, s, run, step } = setup()
  r.x = 375
  run(true)
  step(1)
  expect(s.shots[0].damage).toBe(1.25)
  run(false)
  step(20)
  expect(s.boss.hp).toBe(s.maxHp - 5)
})
