import { expect, it } from 'vitest'
import { heartAttack } from './index'
import { battle } from './match'
import { eyes, hz, width } from './rules'
import settings from '../../../spec/big-orange-heads-options.json'

// Compare the same routines with and without one card. No test-only simulation rules.
const routines = [
  'aim',
  'bounce',
  'turn',
  'pair',
  'pressure',
  'linked',
  'wander',
  'rescue',
  'escape',
  'scavenge',
] as const
type Routine = (typeof routines)[number]
function trial(cards: string[], routine: Routine, ally: string[] = [], iq = 100) {
  const options = structuredClone(settings)
  const c = options.minigames.heartAttack
  // Keep the eyes open and prevent kills from truncating high damage runs.
  c.genieHealth = 100000
  c.initialEnergy = 100
  const players = [[], cards, ally].map((wishIds, i) => ({
    id: String(i),
    name: 'Player ' + i,
    iq,
    genieousness: 0,
    hasOrangeHead: false,
    wishIds,
    nakama: wishIds.includes('nakama') ? (i === 1 ? '2' : '1') : undefined,
  }))
  const game = battle({ players, genieId: '0', random: () => 0.5, options, twist: 'classic', adjustIq() {} })
  const s = game.state,
    [r, a] = s.runners
  r.x = eyes[0]
  a.x = routine === 'pair' || routine === 'rescue' ? r.x : eyes[1]
  if (routine === 'rescue') {
    r.hp = 22
    a.ammo = 5
  }
  let seq = 0
  const input = (id: string, m: object) => game.input(id, { epoch: 0, seq: seq++, ...m })
  const boss = (type: string) => input('0', { type, aim: r.x / width })
  for (let t = 0; t < hz * 18 && !s.winner; t++) {
    const run = (fire: boolean, jump = false, move = 0) => input('1', { type: 'run', fire, jump, move })
    if (!t || t === 60)
      input('2', { type: 'run', fire: routine !== 'linked' || t === 60, jump: routine === 'bounce', move: 0 })
    if (routine === 'wander') {
      run(true, t % 160 === 0, Math.floor(t / 80) % 2 ? 1 : -1)
    } else if (routine === 'scavenge') {
      const cycle = t % 180
      run(true, cycle === 20, cycle < 130 ? 0 : cycle < 155 ? 1 : -1)
    } else if (routine === 'rescue') {
      if (t === 0 || t === 480) boss('gun')
      if (t === 100 || t === 590) boss('release')
      run(true, t % 100 === 0)
    } else if (routine === 'escape') {
      const phase = t % 480
      if (!phase) boss('blast')
      if (phase === 20) boss('release')
      if (phase === 230) boss('right')
      const wave = s.waves.some((w) => w.x > r.x && w.x - r.x < 250)
      run(true, wave && r.jumping < 0, phase >= 22 && phase < 46 ? -1 : phase >= 46 && phase < 70 ? 1 : 0)
    } else if (routine === 'turn') run(true, false, Math.floor((t + 5) / 10) % 2 ? -1 : 1)
    else if (routine === 'bounce') run(true, t % 50 === 0)
    else if (routine === 'linked') {
      if (t === 0) run(true)
      if (r.reload && r.reload - s.tick === 90) {
        run(false)
        run(true)
      }
      if (r.reload && r.reload - s.tick === 165) {
        run(false)
        run(true)
        run(false)
        run(true)
      }
    } else if (routine === 'pressure') {
      if (t === 0 || t === 360 || t === 720) boss('gun')
      if (t === 59 || t === 419 || t === 779) boss('release')
      if (t === 230 || t === 580) boss('right')
      run(true)
    } else if (!t) run(true)
    game.step()
  }
  return [Math.round(s.maxHp - s.boss.hp), r.iq, Math.ceil(r.hp), Math.ceil(a.hp)]
}
it('checks each Omega wish against a routine that triggers it or a targeted interaction', () => {
  const list = heartAttack.wishes('humans')
  const cards = list.slice(
    list.findIndex((w) => w.id === 'last'),
    list.findIndex((w) => w.id === 'nakama') + 1,
  )
  expect(cards).toHaveLength(50)
  // Match each card to a routine where it changes the outcome. The six
  // situational cards below need the explicit setups in wishes.test.ts.
  const damage: Record<Routine, string[]> = {
    aim: [
      'last',
      'saw',
      'belt',
      'property',
      'galaxy',
      'coward',
      'lobotomy',
      'room',
      'potato',
      'overtime',
      'peer',
      'glass',
    ],
    bounce: ['chamber', 'pogo', 'lava', 'quake'],
    turn: ['recycle', 'afterimage'],
    pair: ['squad', 'blood'],
    pressure: ['emergency', 'brain', 'reverse', 'witness', 'martyr', 'mad', 'insurance'],
    linked: ['muscle', 'loans', 'nakama'],
    wander: ['memory', 'diving', 'wall', 'running'],
    rescue: ['cover', 'leap', 'flight'],
    escape: ['enjoy', 'bravery', 'adrenaline'],
    scavenge: ['incompetence'],
  }
  const situational = ['ignorance', 'monkey', 'mind', 'union', 'space', 'donor']
  const tested = [...Object.values(damage).flat(), ...situational, 'education', 'calculated', 'nepotism']
  expect(cards.map((card) => card.id).sort()).toEqual(tested.sort())
  for (const mode of routines) {
    const [base] = trial([], mode)
    for (const id of damage[mode]) {
      const outcome = trial([id], mode)
      expect(outcome.every(Number.isFinite), id).toBe(true)
      const [total] = outcome
      expect(total, id).toBeGreaterThan(base)
      if (id === 'lava' || id === 'afterimage') expect(total, id).toBeLessThan(base * 2)
    }
  }
  expect(trial(['education'], 'aim')[1]).toBe(145)
  expect(trial(['calculated'], 'escape')[1]).toBe(140)
  expect(trial(['reverse', 'saw'], 'pressure')[2]).toBeGreaterThan(0)
  expect(trial(['nakama', 'saw'], 'aim')[0]).toBeGreaterThan(trial(['saw'], 'aim')[0])
  expect(trial(['nepotism'], 'aim', ['nepotism', 'education'])[1]).toBe(145)
  if (process.env.OMEGA_TRIALS) {
    console.log(['Wish', ...routines].join('|'))
    const report = (ids: string[]) => routines.map((mode) => trial(ids, mode).join('/'))
    const base = report([])
    console.log(['Baseline', ...base].join('|'))
    for (const card of cards) {
      const row = report([card.id]).map((outcome, i) => (outcome === base[i] ? '—' : outcome))
      console.log([card.name, ...row].join('|'))
    }
    for (const combo of [
      ['last', 'saw', 'chamber'],
      ['mad', 'emergency'],
      ['nepotism'],
      ['education', 'galaxy'],
      ['monkey', 'lava'],
      ['overtime', 'property', 'loans'],
      ['reverse', 'saw'],
      ['nakama', 'saw'],
      ['saw'],
    ])
      console.log(
        combo.join('+'),
        routines
          .map((mode) =>
            trial(combo, mode, combo[0] === 'nepotism' ? ['education', 'nepotism'] : []).join('/'),
          )
          .join(' '),
      )
  }
})
