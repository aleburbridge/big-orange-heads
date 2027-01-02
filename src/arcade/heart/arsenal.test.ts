import { expect, it } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { canTake, offer } from '../../wishes'
import { wishes } from './wishes'
import { arsenal } from './arsenal'
import { battle } from './match'
import { floor, hz, width, ticks } from './rules'
import { rays, inBeam } from './weapons'

function room(ids: string[], humans = 3) {
  const options = structuredClone(defaults)
  options.minigames.heartAttack.initialEnergy = 100
  const players = Array.from({ length: humans + 1 }, (_, i) => ({
    name: String(i),
    id: String(i),
    iq: 100,
    hasOrangeHead: false,
    wishIds: i ? [] : ids,
  }))
  const game = battle({ players, options, adjustIq() {}, genieId: '0', twist: 'classic', random: () => 0.5 })
  const s = game.state
  let seq = 0
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) game.step()
  }
  const press = (type: string, mode?: string, aim = 0.5) =>
    game.input('0', { seq: ++seq, epoch: s.boss.epoch, type, mode, aim })
  const cast = (mode: string, aim = 0.5) => {
    press('special', mode, aim)
    press('release', undefined, aim)
  }
  const run = (i: number, move = 0, jump = false, fire = false) =>
    game.input(s.runners[i].id, { seq: ++seq, epoch: 0, type: 'run', move, jump, fire })
  return { game, s, step, press, cast, run, genie: players[0] }
}

it('includes every arsenal card in the Genie catalog with a valid offer tier', () => {
  const catalog = wishes('genie')
  expect(catalog).toEqual(expect.arrayContaining(arsenal))
  const { genie } = room([])
  const { ids, prompt } = offer(genie, arsenal, 3, arsenal.length, () => 0, false)
  expect(new Set(ids)).toEqual(new Set(arsenal.map((w) => w.id)))
  const tier = (id: string) => prompt.items[ids.indexOf(id)].rarity
  expect(tier('prism')).toBe('common')
  expect(tier('sweep')).toBe('rare')
  expect(tier('negative')).toBe('legendary')
})

it('keeps wishes that need a second runner out of duels', () => {
  expect(
    arsenal
      .filter((w) => !canTake(w, [], 1))
      .map((w) => w.id)
      .sort(),
  ).toEqual(['mirror', 'puppets', 'turret'])
  expect(arsenal.every((w) => canTake(w, [], 2) && !canTake(w, [w.id], 2))).toBe(true)
  const { s, cast } = room(['mirror'], 2)
  s.runners[1].hp = 0
  cast('mirror')
  expect(s.spell).toBeNull()
  expect(s.energy).toBe(100)
})

it('accepts only learned variants for the requested button', () => {
  const { press, cast, s, game } = room(['clap'])
  press('gun', 'clap')
  cast('mirror')
  press('left', 'sticky')
  expect(s.energy).toBe(100)
  expect(s.action).toBeNull()
  expect(s.spell).toBeNull()
  expect(game.frame(s.runners[0]).modes).toBeUndefined()
  expect(new Set(arsenal.map((c) => c.id)).size).toBe(46)
})

it.each(arsenal)('plays $name through the live input and combat loop', ({ slot, id, cost }) => {
  const { s, game, step, press, cast } = room([id])
  if (slot === 'special') {
    if (id === 'rewind') step(hz * 3)
    if (id === 'madBoss') s.energy = 0
    cast(id)
    if (id === 'madBoss') {
      expect(s.energy).toBe(100)
      expect(s.boss.hp).toBeLessThan(s.maxHp)
    } else {
      expect(s.spell?.id).toBe(id)
      expect(s.energy).toBe(100 - cost)
      step(s.spell!.end - s.tick)
      expect(s.spell).toBeNull()
    }
  } else if (slot === 'passive') {
    s.runners[0].hp = 0
    s.runners[0].hit = 0
    step(hz)
    expect(s.shots.some((b) => b.source === s.runners[0])).toBe(true)
  } else {
    press(slot === 'slam' ? 'left' : slot, id)
    expect(s.action?.mode).toBe(id)
    step(slot === 'gun' ? 12 : 20)
    if (slot === 'gun') expect(s.shots.some((b) => b.mode === id)).toBe(true)
    press('release')
    step(hz * 5)
    expect(s.action).toBeNull()
    if (slot === 'blast') expect(s.beam).toBeGreaterThan(0)
    if (slot === 'slam') expect(s.slam >= 0 || s.runners.some((r) => r.hp < 100)).toBe(true)
  }
  for (const actor of game.actors) expect(Number.isFinite(game.frame(actor).hp)).toBe(true)
})

it('shows the mirrored destinations before moving either runner, then slides both across', () => {
  const { s, step, cast, game } = room(['mirror'])
  const [a, b, c] = s.runners
  cast('mirror', 0.25)
  expect(s.spell?.other).toBe(c)
  expect(game.frame(a).cue).toContain('Jump')
  step(ticks(1.2))
  expect([a.x, c.x]).toEqual([400, 1200])
  step(18)
  expect(a.x).toBeGreaterThan(400)
  expect(a.x).toBeLessThan(1200)
  step(28)
  expect([a.x, b.x, c.x]).toEqual([1200, 800, 400])
})
it.each(['jump', 'run'])('one runner can break the whole mirror by choosing to %s', (how) => {
  const { s, step, cast, run } = room(['mirror'])
  cast('mirror', 0.25)
  step(45)
  run(2, how === 'run' ? -1 : 0, how === 'jump')
  step(30)
  expect(s.spell).toBeNull()
  expect(s.runners[0].x).toBe(400)
})

it.each(['claw', 'gravity', 'possess', 'cannonball', 'inhale', 'sneeze', 'rewind'])(
  'jumping through the wind-up avoids %s',
  (id) => {
    const { s, step, cast, run } = room([id])
    step(180)
    cast(id)
    const r = s.runners[1],
      delay = s.spell!.at - s.tick
    step(delay - 18)
    expect(r.x).toBe(800)
    expect(r.y).toBe(floor)
    run(1, 0, true)
    step(30)
    expect(s.spell?.hit.has(r)).toBeFalsy()
    expect(s.spell?.target).not.toBe(r)
    expect(s.spell?.marks.some((m) => m.r === r)).toBeFalsy()
    expect(r.x).toBe(800)
    expect(r.y).toBeLessThan(floor)
  },
)

it('honors aiming and release for a claw drag and a throw', () => {
  const { s, step, cast, press } = room(['claw'])
  cast('claw')
  expect(s.spell?.at).toBe(27)
  expect(s.spell?.end).toBe(27 + ticks(2.6))
  step(27)
  press('special', 'claw', 0.9)
  step(23)
  const r = s.runners[1]
  expect(r.x).toBeGreaterThan(900)
  expect(r.y).toBeLessThan(floor)
  press('release', undefined, 0.9)
  step(32)
  expect(r.x).toBeGreaterThan(1200)
  expect(r.hp).toBe(80)
  expect(r.y).toBe(floor)
})
it('applies reverse gravity to grounded runners and lets them jump down', () => {
  const { s, cast, step, run } = room(['gravity'])
  cast('gravity')
  step(90)
  const r = s.runners[0],
    y = r.y
  expect(y).toBeLessThan(floor - 200)
  run(0, 0, true)
  step(22)
  expect(r.y).toBeGreaterThan(y + 130)
  step(140)
  expect(r.y).toBe(floor)
})
it('freezes both sides of the firefight and forces time to resume between casts', () => {
  const { s, cast, step, run, press } = room(['stop'])
  cast('stop')
  run(1, 0, false, true)
  press('gun')
  step(60)
  expect(s.shots.some((b) => b.human)).toBe(true)
  expect(s.shots.some((b) => !b.human)).toBe(true)
  expect(s.boss.hp).toBe(s.maxHp)
  expect(s.runners[1].hp).toBe(100)
  press('release')
  step(121)
  s.energy = 100
  cast('stop')
  expect(s.spell).toBeNull()
  step(30)
  expect(s.boss.hp).toBeLessThan(s.maxHp)
})
it('steers a sweeping laser without charging a runner twice', () => {
  const { s, press, step } = room(['sweep'])
  press('blast', 'sweep')
  step(45)
  const hp = s.runners[1].hp
  expect(hp).toBeLessThan(100)
  step(12)
  expect(s.runners[1].hp).toBe(hp)
  press('aim', undefined, 0.82)
  step(70)
  expect(s.runners[2].hp).toBeLessThan(100)
})
it('keeps a reachable opening in Negative Space even on a far edge', () => {
  const { s } = room(['negative'])
  for (const x of [0, width]) {
    const beams = rays(s, { kind: 'locked', start: 0, x, mode: 'negative' })
    const r = s.runners[1]
    r.x = x
    expect(inBeam(r, beams)).toBe(true)
    r.x = x === 0 ? 520 : 1080
    expect(inBeam(r, beams)).toBe(false)
  }
})
it('holds the feint and rebounds a wave only once', () => {
  const { s, step, press } = room(['feint', 'newton'])
  press('left', 'feint')
  step(90)
  expect(s.waves).toHaveLength(0)
  press('release')
  step(18)
  expect(s.waves).toHaveLength(1)
  press('right', 'newton')
  step(200)
  expect(s.waves[0]?.direction).toBe(1)
  step(160)
  expect(s.waves).toHaveLength(0)
})
it('releases suspended bullets on a disconnect and never leaves a held action', () => {
  const { game, s, press, step } = room(['delayed'])
  press('gun', 'delayed')
  step(24)
  expect(s.shots.length).toBeGreaterThan(1)
  expect(s.shots.every((b) => b.held)).toBe(true)
  game.clear(s.boss)
  step(50)
  expect(s.shots.length).toBe(0)
  expect(s.runners[1].hp).toBeLessThan(100)
})
it('lets the hostage jump free and stops redirecting shots', () => {
  const { s, cast, step, run } = room(['hostage'])
  cast('hostage', 0.25)
  step(60)
  const r = s.runners[0]
  s.shots.push({ x: 375, y: 320, vx: 0, vy: -1000, human: true, damage: 2 })
  step()
  expect(r.hp).toBe(98)
  expect(s.boss.hp).toBe(s.maxHp)
  run(0, 0, true)
  step(60)
  run(0, 0, true)
  step(2)
  expect(s.spell).toBeNull()
})
