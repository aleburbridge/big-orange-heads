import { it, expect } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { battle } from './match'
import { floor, hz, ticks, targetY, width, eyes } from './rules'

function fight(
  cards: string[] = [],
  ally: string[] = [],
  iq = 100,
  overrides: Partial<typeof defaults.minigames.heartAttack> = {},
  boss: string[] = [],
  third?: string[],
) {
  const options = structuredClone(defaults)
  Object.assign(options.minigames.heartAttack, overrides)
  const players = [boss, cards, ally, ...(third ? [third] : [])].map((wishIds, i) => ({
    id: String(i),
    nakama: wishIds.includes('nakama') ? (i === 1 ? '2' : '1') : undefined,
    name: ['Genie', 'Pip', 'Olive', 'Bee'][i],
    iq,
    hasOrangeHead: false,
    wishIds,
  }))
  const changes: [string, number][] = []
  const game = battle({
    options,
    players,
    genieId: '0',
    random: () => 0.5,
    twist: 'classic',
    adjustIq: (id, d) => {
      changes.push([id, d])
    },
  })
  const s = game.state,
    [r, a] = s.runners
  let seq = 0
  function step(n = 1) {
    for (let i = 0; i < n; i++) game.step()
  }
  function run(fire = false, jump = false, move = 0, p = r) {
    game.input(p.id, { type: 'run', fire, jump, move, seq: ++seq, epoch: p.epoch })
  }
  function hit(damage = 5, p = r) {
    s.shots.push({ human: false, x: p.x, y: p.y - 49, vx: 0, vy: 0, damage })
    step()
  }
  function wave(p = r) {
    s.waves.push({ x: p.x, direction: 1, hit: new Set() })
    step()
  }
  function laser(x = r.x) {
    s.action = { kind: 'locked', start: s.tick - ticks(s.c.blastWarningSeconds), x }
    step()
  }
  return { s, r, a, run, step, hit, wave, laser, game, changes }
}

it('keeps a projectile linked to its own runner during a round', () => {
  const { r, s, run, step } = fight()
  run(true)
  step()
  expect(s.shots[0].owner).toBe(r)
})

it('Last Laugh', () => {
  const { s, r, step, run } = fight(['last', 'last'])
  r.ammo = 2
  run(true)
  step(7)
  expect(s.shots.map((b) => b.damage)).toEqual([1, 30])
  expect(s.shots[1].giant).toBe(true)
})

it('One in the Chamber', () => {
  const { s, r, step, run, game } = fight(['chamber', 'last'])
  r.ammo = 10
  run(false, true)
  expect(r.chamber).toBe(false)
  step(hz)
  r.ammo = 1
  expect(game.frame(r).chamber).toBe('jump')
  run(true, true)
  step()
  expect(s.shots[0].damage).toBe(30)
  run()
  step(3 * hz)
  expect(r.chamber).toBe(false)
})

it('Sawed Off', () => {
  const { s, r, step, run } = fight(['saw'])
  expect(r.ammo).toBe(10)
  run(true)
  step()
  expect(s.shots.map((b) => Math.sign(b.vx))).toEqual([0, -1, 1])
  step(54)
  expect(r.ammo).toBe(0)
  run()
  step(180)
  expect(r.ammo).toBe(10)
})

it('Muscle Memory', () => {
  const { s, game, r, step, run } = fight(['muscle'])
  r.ammo = 1
  run(true)
  step()
  run()
  step(90)
  expect(game.frame(r).quick).toBe(true)
  run(true)
  expect(r.reload).toBe(0)
  expect(r.ammo).toBe(30)
})

it('Emergency Reserves', () => {
  const { r, hit } = fight(['emergency'])
  r.ammo = 3
  hit()
  expect(r.ammo).toBe(30)
  r.ammo = 0
  r.reload = 100
  hit()
  expect(r.reload).toBe(0)
  expect(r.ammo).toBe(30)
})

it('Belt Fed', () => {
  const { game, r, step, run } = fight(['belt'])
  r.ammo = 1
  run(true)
  step(181)
  expect(r.capacity).toBe(40)
  run()
  expect(r.capacity).toBe(30)
  expect(r.ammo).toBe(30)
  r.ammo = 1
  run(true)
  step(186)
  game.clear(r)
  expect(r.capacity).toBe(30)
})

it('Weaponized Incompetence', () => {
  const { s, step, run } = fight(['incompetence'])
  run(true)
  step(69)
  const missile = s.shots.find((b) => b.giant)
  expect(missile?.seek).toBe(375)
  expect(missile?.damage).toBe(5)
})

it('Higher Education', () => {
  const { r, step, run, changes } = fight(['education', 'education'])
  r.x = 375
  run(true)
  step(69)
  expect(changes).toEqual([['1', 10]])
  expect(r.iq).toBe(110)
})

it('Photographic Memory', () => {
  const { r, s, step, run } = fight(['memory'])
  r.x = 375
  run(true)
  step(69)
  r.x = 600
  step(4)
  expect(s.shots.at(-1)?.seek).toBe(375)
  s.opened = s.tick
  step(6)
  expect(s.shots.at(-1)?.seek).toBeUndefined()
})

it('Intellectual Property', () => {
  const { r, s, step } = fight(['property'], [], 104)
  r.ammo = 0
  r.reload = 1
  step()
  expect(s.shots.reduce((sum, b) => sum + b.damage, 0)).toBe(20)
  expect(s.shots.every((b) => b.extra)).toBe(true)
})

it('Galaxy Brain', () => {
  const { r, s, step } = fight(['galaxy'])
  step(20)
  expect(s.shots.length).toBe(2)
  r.iq = 49
  step(20)
  expect(s.shots).toHaveLength(0)
})

it('Student Loans', () => {
  const { r, run, step, changes } = fight(['loans'])
  r.ammo = 0
  r.reload = 100
  run(true)
  run(true)
  expect(r.iq).toBe(100)
  run()
  step(5)
  run(true)
  expect(r.reload).toBe(0)
  expect(changes).toEqual([['1', -20]])
})

it('Reloading Is for Cowards', () => {
  const { r, run, step, changes } = fight(['coward'], [], 2)
  r.ammo = 1
  run(true)
  step(13)
  expect(r.iq).toBe(0)
  expect(changes).toHaveLength(2)
  expect(r.reload).toBeGreaterThan(0)
})

it('Lobotomy', () => {
  for (const iq of [0, 100]) {
    const { r, s, step } = fight(['lobotomy'], [], iq)
    r.reload = 120
    r.ammo = 0
    step(12)
    expect(s.shots).toHaveLength(iq ? 1 : 2)
    expect(r.reload).toBe(120)
  }
})

it('Ignorance Is Bliss', () => {
  for (const iq of [49, 50]) {
    const { s, r, step, run } = fight(['ignorance'], [], iq)
    s.blobs.push({ x: r.x, lands: 0 })
    run(false, true)
    step(15)
    run(false, true)
    expect(r.jumping).toBe(iq < 50 ? 15 : 0)
    step()
    run(false, true)
    expect(r.jumping).toBe(iq < 50 ? 15 : 0)
  }
})

it('Monkey See, Monkey Do', () => {
  const { s, r, a, run, step } = fight(['monkey'])
  a.iq = 110
  run(false, true)
  step(10)
  run(false, true, 0, a)
  run(false, true)
  expect(r.jumping).toBe(10)
  expect(s.shots).toHaveLength(5)
  expect(r.primed).toBe(false)
})

it('Mind Over Matter', () => {
  const { r, run, step } = fight(['mind'])
  run(false, true)
  step(6)
  run(false, true)
  step(50)
  const y = r.y
  step(40)
  expect(r.y).toBe(y)
  expect(r.iq).toBe(95)
  step(90)
  expect(r.y).toBe(floor)
})

it('Pogo Stick', () => {
  const { r, run, step, wave, s } = fight(['pogo'])
  run(false, true)
  step(ticks(s.c.jumpSeconds) - 1)
  wave()
  expect(r.hp).toBe(100)
  expect(r.jumping).toBe(s.tick)
  expect(s.shots.reduce((v, b) => v + b.damage, 0)).toBe(10)
})

it('The Floor Is Lava', () => {
  const { r, s, step, run } = fight(['lava'])
  run(true, true)
  step()
  expect(s.shots).toHaveLength(2)
  run()
  step(48)
  run(false, true)
  expect(r.jumps).toBe(2)
  step(108)
  expect(r.jumps).toBe(0)
})

it('Diving Board', () => {
  const { r, s, run, step } = fight(['diving'])
  const x = r.x
  run(false, true, 1)
  run()
  step(10)
  expect(r.x - x).toBeGreaterThan(90)
  expect(s.shots).toHaveLength(2)
  step(50)
  expect(r.dive).toBe(0)
})

it('Ricochet', () => {
  const { s, r, run, step } = fight(['wall'])
  r.x = 30
  run(true)
  step()
  expect(s.shots[0].vx).toBeGreaterThan(0)
  run()
  step(14)
  expect(s.boss.hp).toBe(s.maxHp - 4)
})

it('Running Start', () => {
  const { s, step, run } = fight(['running'])
  run(false, false, 1)
  step(31)
  run(false, false, -1)
  step()
  expect(s.shots).toHaveLength(5)
  run(false, false, 1)
  step()
  expect(s.shots).toHaveLength(5)
})

it('Goo Enjoyer', () => {
  for (const goo of [true, false]) {
    const { s, r, run, step } = fight(['enjoy'])
    if (goo) s.blobs.push({ x: r.x, lands: 0 })
    step(goo ? 24 : 120)
    run(false, false, 1)
    step()
    expect(s.shots[0].damage).toBe(6)
    expect(r.charge).toBe(0)
  }
})

it('Brain Damage', () => {
  const { r, s, hit, laser } = fight(['brain'], [], 100, {}, ['beam'])
  hit()
  expect(s.shots.reduce((n, b) => n + b.damage, 0)).toBe(10)
  s.shots = []
  laser()
  expect(r.iq).toBe(90)
  expect(s.shots.reduce((n, b) => n + b.damage, 0)).toBe(30)
})

it('Room Temperature IQ', () => {
  const { r, run, step, s } = fight(['room'], [], 10)
  step(hz * 3)
  expect(r.iq).toBe(0)
  expect(r.emplacements).toBe(2)
  expect(s.shots).toHaveLength(2)
  run(false, false, 1)
  step()
  expect(r.emplacements).toBe(0)
})

it('Calculated Risk', () => {
  const { s, r, run, game, step, wave } = fight(['calculated'])
  s.energy = 100
  r.x = 800
  game.input('0', { type: 'blast', epoch: 0, seq: 1, aim: 0.5 })
  step(ticks(s.c.blastHoldSeconds))
  game.input('0', { type: 'release', epoch: 0, seq: 2, aim: 0.5 })
  run(false, true, 1)
  step(ticks(s.c.blastWarningSeconds))
  expect(r.iq).toBe(110)
  wave()
  expect(r.iq).toBe(120)
  expect(r.hp).toBe(100)
})

it('Hot Potato', () => {
  const { s, r, run, step } = fight(['potato'])
  r.x = 100
  r.ammo = 1
  s.action = { kind: 'slam', x: 0, start: 0 }
  run(true)
  step(16)
  expect(s.action).toBeNull()
  expect(s.maxHp - s.boss.hp).toBe(13)
})

it('Recycling', () => {
  const { s, r, a, run, step } = fight(['recycle'])
  r.ammo = 1
  a.ammo = 1
  run(true, false, 0, a)
  step()
  expect(s.drops).toHaveLength(1)
  r.x = s.drops[0].x
  step(3)
  expect(s.drops).toHaveLength(0)
  expect(r.ammo).toBe(16)
  expect(a.reload).toBeGreaterThan(0)
})

it('Reverse Engineering', () => {
  const { s, r, run, step, hit } = fight(['reverse'])
  r.ammo = 1
  run(true)
  step()
  hit()
  expect(r.hp).toBe(100)
  expect(s.shots.filter((b) => b.seek !== undefined)).toHaveLength(6)
  r.reload = 0
  r.ammo = 2
  hit()
  expect(r.hp).toBe(95)
})

it('Overtime', () => {
  const { s, r, step, run } = fight(['overtime'])
  r.reload = 1
  r.ammo = 0
  step()
  expect(s.copies[0].left).toBe(29)
  run(false, false, 1)
  step(200)
  expect(s.maxHp - s.boss.hp).toBe(30)
  expect(s.copies).toHaveLength(0)
})

it('Afterimage', () => {
  const { run, s, step } = fight(['afterimage', 'dash'])
  run(false, false, 1)
  step()
  run()
  step()
  run(false, false, -1)
  step()
  expect(s.copies).toHaveLength(1)
  run()
  run(false, false, -1)
  step()
  expect(s.copies).toHaveLength(2)
  run(false, false, 1)
  step()
  expect(s.copies).toHaveLength(2)
  step(121)
  expect(s.copies).toHaveLength(0)
})

it('Bravery', () => {
  const { s, r, run, step, game } = fight(['bravery'])
  s.energy = 100
  r.x = 200
  game.input('0', { type: 'left', seq: 1, epoch: 0, aim: 0 })
  step(15)
  run(false, false, 1)
  step(37)
  expect(s.maxHp - s.boss.hp).toBe(20 * s.c.weakSpotMultiplier)
  expect(r.hp).toBe(100)
})

it('Seismic Activity', () => {
  const { run, step, s } = fight(['quake'])
  run(false, true)
  step(ticks(s.c.jumpSeconds))
  expect(s.quakes).toHaveLength(2)
  step(150)
  expect(s.maxHp - s.boss.hp).toBe(12)
  expect(s.quakes).toHaveLength(0)
})

it('Firing Squad', () => {
  const { s, r, a, run, step } = fight(['squad'])
  r.x = a.x
  run(true)
  run(true, false, 0, a)
  step()
  expect(s.maxHp - s.boss.hp).toBe(2)
  expect(r.linked).toBe(true)
  run(false, false, 0, a)
  step()
  expect(r.linked).toBe(false)
})

it('Cover Me!', () => {
  const { s, r, a, run, step, hit } = fight(['cover'])
  r.x = a.x
  a.ammo = 0
  a.reload = 30
  run(true)
  step()
  expect(s.shots).toHaveLength(2)
  hit()
  expect(r.hp).toBe(100)
  expect(s.shots).toHaveLength(3)
  step(30)
  hit()
  expect(r.hp).toBe(95)
})

it('Leapfrog', () => {
  const { s, r, a, run, step } = fight(['leap'])
  a.x = r.x
  run(false, true)
  step(22)
  expect(r.y).toBeLessThan(floor - s.c.jumpHeight)
  expect(s.copies[0].y).toBe(floor)
  expect(s.copies[0].left).toBe(16)
})

it('Unionize', () => {
  const { s, r, a, step, hit } = fight(['union'])
  a.x = r.x
  step(179)
  expect(a.shield).toBeUndefined()
  step()
  expect(a.shield).toBeDefined()
  a.x += 200
  hit(10, a)
  expect(a.hp).toBe(100)
  hit()
  expect(r.hp).toBe(95)
  expect(s.tick).toBe(182)
})

it('Personal Space', () => {
  const { s, r, a, run, step } = fight(['space'])
  a.x = r.x + 65
  run(false, false, 1)
  step(16)
  expect(s.maxHp - s.boss.hp).toBe(15)
  run(false, false, -1)
  step(16)
  expect(s.maxHp - s.boss.hp).toBe(15)
})

it('Peer Review', () => {
  const { r, a, s, run, step } = fight(['peer'])
  r.x = eyes[0]
  a.x = eyes[1]
  run(true)
  run(true, false, 0, a)
  step()
  run()
  run(false, false, 0, a)
  step(30)
  expect(s.maxHp - s.boss.hp).toBe(16)
  expect(s.shots).toHaveLength(0)
  s.opened = 1
  r.x = a.x = width / 2
  run(true)
  run(true, false, 0, a)
  step()
  run()
  run(false, false, 0, a)
  step(30)
  expect(s.maxHp - s.boss.hp).toBe(32)
})

it('Blood Transfusion', () => {
  const { s, r, a, run, step } = fight(['blood'])
  a.hp = 90
  a.x = r.x
  step(59)
  expect(r.hp).toBe(96)
  run(true)
  run(true, false, 0, a)
  step()
  expect([a.hp, r.hp]).toEqual([95, 95])
  expect(s.shots).toHaveLength(4)
})

it('Nepotism', () => {
  const { r, a, run, step, wave, s, changes } = fight(['nepotism', 'calculated'], ['nepotism', 'nepotism'])
  run(false, true)
  step(18)
  wave()
  expect([r.iq, a.iq]).toEqual([110, 120])
  expect(changes).toHaveLength(2)
  expect(s.shots[0].seek).toBe(eyes[1])
})

it('Organ Donor', () => {
  const { s, r, a, hit } = fight(['donor', 'dash', 'haste'], [], 100, {}, [], ['air'])
  const third = s.runners[2]
  r.x = third.x
  hit(100)
  expect(a.cards).toEqual([])
  expect(third.cards).toEqual(['air', 'dash', 'haste'])
  expect(third.dash).toBe(true)
  expect(third.haste).toBe(1.15)
  const second = fight(['donor'], ['stone', 'dash'])
  second.hit(100, second.a)
  expect(second.r.stone).toBe(1)
  expect(second.r.dash).toBe(false)
})

it('Witness Me', () => {
  const { r, s, hit, step, run } = fight(['witness'])
  run(true)
  step(69)
  run()
  step(20)
  expect(r.dealt).toBe(12)
  hit(100)
  expect(s.maxHp - s.boss.hp).toBeCloseTo(15.6)
})

it('Martyr Complex', () => {
  const { r, a, s, hit, step } = fight(['martyr'])
  a.x = r.x + 100
  hit()
  expect(s.shots).toHaveLength(5)
  hit(10, a)
  expect(a.hp).toBe(100)
  step(hz)
  hit(10, a)
  expect(a.hp).toBe(90)
})

it('Glass Cannon', () => {
  const { s, r, step, run, hit } = fight(['glass'])
  r.x = eyes[0]
  run(true)
  step(28)
  expect(r.reserve).toBe(3)
  hit()
  expect(r.reserve).toBe(0)
  step(30)
  expect(r.reserve).toBe(5)
  r.ammo = 1
  step(2)
  expect(r.reserve).toBe(0)
  expect(s.shots.filter((b) => b.extra)).toHaveLength(5)
})

it('Adrenaline Junkie', () => {
  const { s, r, run, step, wave } = fight(['adrenaline'])
  run(false, true)
  step(12)
  wave()
  expect(r.echo).toBe('wave')
  run(true)
  step(2)
  expect(r.echo).toBeUndefined()
  expect(s.shots.filter((b) => b.echo).map((b) => b.damage)).toEqual([s.c.waveDamage])
})

it('Mutually Assured Destruction', () => {
  const { s, r, hit } = fight(['mad'])
  r.ammo = 10
  hit()
  expect(r.ammo).toBe(0)
  expect(r.reload).toBeGreaterThan(0)
  hit()
  expect(s.maxHp - s.boss.hp).toBe(20)
  r.reload = 0
  r.ammo = 5
  hit(100)
  expect(s.maxHp - s.boss.hp).toBe(50)
})

it('Life Insurance', () => {
  const { s, r, run, step, hit } = fight(['insurance', 'witness'])
  hit(100)
  expect(r.hp).toBe(1)
  run(true)
  hit(100)
  step(298)
  expect(r.hp).toBe(1)
  expect(r.ammo).toBe(30)
  step()
  expect(r.hp).toBe(0)
  expect(r.crash).toBe(s.tick)
  step()
  expect(r.crash).toBe(s.tick - 1)
})

it('Fight or Flight', () => {
  for (const hp of [50, 49, 25, 24]) {
    const { s, r, run } = fight(['flight'])
    r.hp = hp
    r.ammo = 2
    run(false, true)
    expect(r.ammo).toBe(hp < 25 ? 30 : 2)
    expect(s.shots.reduce((total, b) => total + b.damage, 0)).toBe(hp < 50 ? 10 : 0)
  }
})

it('My Nakama', () => {
  const { r, a, step, s } = fight(['nakama', 'overtime'], ['nakama', 'overtime'])
  r.ammo = a.ammo = 0
  r.reload = 90
  a.reload = 1
  step()
  expect([r.ammo, a.ammo]).toEqual([30, 30])
  expect(s.copies).toHaveLength(2)
})

it('bounds repeated jumps even when the player never stops bouncing', () => {
  const { r, run, step } = fight(['lava'])
  for (let i = 0; i < 12; i++) {
    run(false, true)
    step(50)
  }
  expect(r.jumps).toBe(2)
  step(hz)
  expect(r.jumps).toBe(0)
})

it('reversing every tick does not spawn an army', () => {
  const { s, run, step } = fight(['afterimage'])
  for (let i = 0; i < 250; i++) {
    run(false, false, i % 2 ? 1 : -1)
    step()
    expect(s.copies.length).toBeLessThanOrEqual(1)
  }
  expect(s.copies).toHaveLength(1)
})

it('two mimics cannot bounce the same jump back and forth', () => {
  const { r, a, step, run } = fight(['monkey'], ['monkey'])
  run(false, true)
  step(3)
  run(false, true, 0, a)
  step(4)
  run(false, true)
  step(2)
  run(false, true, 0, a)
  expect(r.jumping).toBe(7)
  expect(a.jumping).toBe(3)
})

it('Running Start tolerates lifting a thumb between the two buttons', () => {
  for (const gap of [5, 15]) {
    const { run, s, step } = fight(['running'])
    run(false, false, 1)
    step(31)
    run()
    step(gap)
    run(false, false, -1)
    step()
    expect(s.shots.length).toBe(gap === 5 ? 5 : 0)
  }
})

it('a hit cannot release a destroyed reserve using Mutually Assured Destruction', () => {
  const { r, s, hit } = fight(['glass', 'mad'])
  r.reserve = 20
  hit()
  expect(r.reload).toBeGreaterThan(0)
  expect(s.shots).toHaveLength(0)
})

it('skips an already-owned unique wish when inheriting from another runner', () => {
  const { r, a, hit } = fight(['dash', 'donor'], ['dash', 'air'])
  hit(100, a)
  expect(r.cards).toEqual(['dash', 'donor', 'air'])
  expect(r.air).toBe(1)
})

it('One in the Chamber ends before the first shot bought with IQ', () => {
  const { s, r, run, step, game } = fight(['chamber', 'coward', 'last'])
  r.ammo = 1
  run(true, true)
  step(7)
  expect(s.shots.map((b) => b.damage)).toEqual([30, 1])
  expect(game.frame(r)).toMatchObject({ spending: true, chamber: undefined, iq: 99 })
})
