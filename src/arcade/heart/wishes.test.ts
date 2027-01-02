import { it, expect } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import { battle } from './match'
import { floor } from './rules'

function fight(cards: string[] = [], ally: string[] = [], iq = 100, third?: string[]) {
  const options = structuredClone(defaults)
  const players = [[], cards, ally, ...(third ? [third] : [])].map((wishIds, i) => ({
    id: String(i),
    name: ['Genie', 'Pip', 'Olive', 'Bee'][i],
    iq,
    genieousness: 0,
    hasOrangeHead: false,
    wishIds,
  }))
  const game = battle({
    random: () => 0.5,
    options,
    players,
    genieId: '0',
    twist: 'classic',
    adjustIq() {},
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
  return { s, r, a, run, step, hit }
}

it('applies IQ, ally and dash conditions to movement wishes', () => {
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

  checkCopyJump()
  checkHover()
  checkAfterimages()
})

function checkCopyJump() {
  const { s, r, a, run, step } = fight(['monkey'])
  a.iq = 110
  run(false, true)
  step(10)
  run(false, true, 0, a)
  run(false, true)
  expect(r.jumping).toBe(10)
  expect(s.shots).toHaveLength(5)
  expect(r.primed).toBe(false)
}

function checkHover() {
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
}

function checkAfterimages() {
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
}

it('applies proximity effects to the right teammate during damage and death', () => {
  checkShield()
  checkSpacing()
  checkDonation()
})

function checkShield() {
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
}

function checkSpacing() {
  const { s, r, a, run, step } = fight(['space'])
  a.x = r.x + 65
  run(false, false, 1)
  step(16)
  expect(s.maxHp - s.boss.hp).toBe(15)
  run(false, false, -1)
  step(16)
  expect(s.maxHp - s.boss.hp).toBe(15)
}

function checkDonation() {
  const { s, r, a, hit } = fight(['donor', 'dash', 'haste'], [], 100, ['air'])
  const third = s.runners[2]
  r.x = third.x
  hit(100)
  expect(a.cards).toEqual([])
  expect(third.cards).toEqual(['air', 'dash', 'haste'])
  expect(third.dash).toBe(true)
  expect(third.haste).toBe(1.15)
  const second = fight(['donor'], ['brainFood', 'stone', 'dash'])
  second.hit(100, second.a)
  expect(second.r.stone).toBe(1)
  expect(second.r.dash).toBe(false)
}
