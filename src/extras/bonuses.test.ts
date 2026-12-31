import { createPlayer } from '../players'
import { describe, expect, it, vi } from 'vitest'
import defaults from '../../spec/big-orange-heads-options.json'
import type { Player } from '../types'
import { createBonuses, popupChance, type BonusView } from './host'
import { answer, expired, randomKinds, startChallenge } from './challenges'
import { rmsDb, rocking, soundBurst, startCry } from './sensors'
import { validateBonuses } from './validate'

function fixture(kind: (typeof randomKinds)[number] = 'betNow', rng = () => 0) {
  let now = 0
  const options = structuredClone(defaults)
  options.popups.chancePerPlayerPercent = 100
  for (const key of randomKinds) options.popups[key].weight = Number(kind === key)
  const players: Player[] = ['one', 'two'].map((id) => createPlayer(id, id, options.startingStats))
  const [a, b] = players
  const emit = vi.fn()
  const game = createBonuses({ players, genie: () => a.id, now: () => now, options, random: rng, emit })
  const tick = (time: number, playing = false) => {
    now = time
    return game.tick(playing)
  }
  const view = (owner = a) => game.view(owner) as BonusView | undefined
  const respond = (op: string, value?: unknown, id = view()?.offer?.id) => game.input(a, { op, id, value })
  const elapse = (time: number) => {
    now = time
  }
  return { a, b, game, tick, view, options, emit, respond, elapse }
}
describe('One private offer at a time', () => {
  it('applies the relative luck cap', () => {
    expect(popupChance(defaults, -4)).toBe(0.05)
    expect(popupChance(defaults, 1)).toBe(0.05)
    expect(popupChance(defaults, 26)).toBe(0.075)
    expect(popupChance(defaults, 51)).toBe(0.1)
    expect(popupChance(defaults, 500)).toBe(0.1)
  })
  it('counts only available time and discards unfinished offers when play begins', () => {
    const { a, b, tick, view, respond } = fixture()
    tick(4000)
    tick(4000, true)
    tick(12000, true)
    tick(14000)
    tick(14999)
    expect(view()).toBeUndefined()
    tick(15000)
    const id = view()!.offer!.id
    expect(view(b)).toBeUndefined()
    tick(15100, true)
    respond('bet', 20, id)
    expect(a.stats.gold).toBe(100)
    tick(16500)
    tick(25099)
    expect(view()).toBeUndefined()
    tick(25100)
    expect(view()?.offer?.id).not.toBe(id)
    respond('decline')
    expect(view()?.offer).toBeUndefined()
    expect(a.stats.gold).toBe(100)
  })
  it('counts only the time on either side of a showdown towards the next random offer', () => {
    const { game, tick, view } = fixture()
    tick(4000)
    game.enterShowdown()
    tick(49000)
    game.leaveShowdown()
    tick(49999)
    expect(view()).toBeUndefined()
    tick(50000)
    expect(view()?.offer?.kind).toBe('betNow')
  })
  it('keeps the remaining random popup cooldown across a showdown and a mid-Ready restore', () => {
    const { game, a, b, tick, options, respond } = fixture()
    tick(5000)
    respond('decline')
    tick(7000)
    game.enterShowdown()
    let time = 17000
    tick(time)
    const saved = JSON.parse(JSON.stringify(game.checkpoint()))
    expect(saved.cooldown - time).toBe(8000)
    const restored = createBonuses(
      { players: [a, b], genie: () => a.id, options, emit: vi.fn(), random: () => 0, now: () => time },
      saved,
    )
    restored.enterShowdown()
    time = 27000
    tick(time)
    game.leaveShowdown()
    restored.leaveShowdown()
    for (time of [34999, 35000]) {
      tick(time)
      restored.tick(false)
      expect(!!game.checkpoint().popup).toBe(time === 35000)
      expect(restored.checkpoint()).toEqual(game.checkpoint())
    }
  })
  it('rechecks owner and funds and never duplicates dragons, even with no luck', () => {
    const { options, game, a, b, tick, view, respond, emit } = fixture()
    options.popups.chancePerPlayerPercent = 0
    a.stats.gold = b.stats.gold = 6000
    tick(10000, true)
    expect(view()).toBeUndefined()
    tick(10001)
    const id = view()!.offer!.id
    game.input(b, { op: 'buy', id })
    expect(b.stats.gold).toBe(6000)
    a.stats.gold = 2999
    respond('buy')
    expect(a.stats.strength).toBe(1)
    a.stats.gold = 6000
    respond('buy')
    respond('buy', undefined, id)
    expect(a.stats.strength).toBe(26)
    expect(emit.mock.calls).toEqual([['strength.gained', { playerId: a.id, gain: 25 }]])
    expect(a.stats.gold).toBe(3000)
    tick(10002)
    expect(view()?.offer).toBeUndefined()
    const offer = view(b)?.offer
    expect(offer?.kind).toBe('dragon')
    game.input(b, { op: 'decline', id: offer?.id })
    tick(20000)
    expect(view(b)).toBeUndefined()
    game.roundEnded([])
    tick(30000)
    expect(view(b)?.offer?.kind).toBe('dragon')
    expect(view(a)).toBeUndefined()
  })
  it('rejects an expired purchase on receipt, even between host ticks, and repeats next round', () => {
    const { a, game, tick, view, options, elapse } = fixture()
    a.stats.gold = 3000
    tick(0)
    const id = view()?.offer?.id
    expect(view()?.offer?.kind).toBe('dragon')
    elapse(options.popups.offerSeconds * 1000)
    game.input(a, { op: 'buy', id })
    expect(a.stats.gold).toBe(3000)
    tick(options.popups.offerSeconds * 1000)
    expect(view()?.offer?.kind).not.toBe('dragon')
    tick(15000, true)
    game.roundEnded([])
    tick(15010)
    expect(view()?.offer?.kind).toBe('dragon')
    expect(view()?.offer?.id).not.toBe(id)
    game.input(a, { op: 'buy', id })
    expect(a.stats.gold).toBe(3000)
  })
  it('expires the button before the next clock tick and never auto-accepts a wager', () => {
    const { a, game, tick, view, elapse } = fixture()
    tick(5000)
    const offer = view()!.offer!
    elapse(offer.until)
    game.input(a, { op: 'bet', id: offer.id, value: 50 })
    expect(a.stats.gold).toBe(100)
    tick(offer.until)
    expect(view()?.offer).toBeUndefined()
    game.roundEnded([a.id])
    expect(a.stats.gold).toBe(100)
  })
  it('queues dragons in eligibility order and bypasses the random cooldown', () => {
    const { game, a, b, tick, view, respond } = fixture()
    tick(5000)
    b.stats.gold = 3000
    tick(5050)
    a.stats.gold = 3000
    tick(5100)
    expect(view()?.offer?.kind).toBe('betNow')
    expect(view(b)?.offer).toBeUndefined()
    respond('decline')
    tick(5150)
    expect(view(b)?.offer?.kind).toBe('dragon')
    tick(5200, true)
    game.roundEnded([])
    tick(5300)
    expect(view(a)?.offer?.kind).toBe('dragon')
    respond('decline')
    tick(5400)
    expect(view(b)?.offer?.kind).toBe('dragon')
  })
  it.each([2, 3])('pays a %i× wager placed before a round exactly once', (multiplier) => {
    const { a, game, options, tick, view, respond } = fixture()
    options.popups.betNow.doubleWeight = multiplier === 2 ? 1 : 0
    options.popups.betNow.wagerStepGold = 5
    tick(5000)
    const id = view()!.offer!.id
    for (const v of [-1, 0, 1.2, 22, 500, '5', null, NaN]) respond('bet', v)
    expect(a.stats.gold).toBe(100)
    respond('bet', 25)
    respond('bet', 25, id)
    expect(a.stats.gold).toBe(75)
    tick(5100, true)
    game.roundEnded([a.id])
    game.roundEnded([a.id])
    expect(a.stats.gold).toBe(75 + 25 * multiplier)
  })
  it('can only predict a human and keeps that bet across ordinary rounds', () => {
    const { game, tick, view, a, b } = fixture('betNow', () => 0.6)
    tick(5000)
    const offer = view(b)!.offer!
    expect(offer).toMatchObject({ prediction: { event: 'genie', target: b.id } })
    game.input(b, { op: 'bet', id: offer.id, value: 10 })
    for (let i = 0; i < 5; i++) game.roundEnded([a.id])
    expect(b.stats.gold).toBe(90)
    game.nextGenie(b.id)
    game.nextGenie(b.id)
    expect(b.stats.gold).toBe(110)
  })
  it('settles next-Genie losses and refunds open bets on dispose', () => {
    const { game, tick, view, a, b } = fixture('betNow', () => 0.6)
    tick(5000)
    game.input(b, { op: 'bet', id: view(b)!.offer!.id, value: 70 })
    game.roundEnded([b.id])
    expect(b.stats.gold).toBe(30)
    game.nextGenie(a.id)
    expect(b.stats.gold).toBe(30)
    tick(15000)
    game.input(b, { op: 'bet', id: view(b)!.offer!.id, value: 15 })
    expect(b.stats.gold).toBe(15)
    game.dispose()
    game.dispose()
    expect(b.stats.gold).toBe(30)
  })
})

describe('Challenges', () => {
  const opts = defaults.popups
  it.each([0.15, 0.99])(
    'rewards only unlocked personal stats once, even with a stray settings key and a retry (roll %s)',
    (roll) => {
      const rng = vi.fn(() => 0.15)
      const { a, view, tick, respond, options } = fixture('confusingColorTap', rng)
      Object.assign(options.startingStats, { strenght: 1 })
      a.hasOrangeHead = true
      a.stats.iq = 0
      tick(5000)
      respond('start')
      const o = view()!.offer!
      if (o.kind !== 'confusingColorTap' || o.challenge?.kind !== 'confusingColorTap') throw Error()
      expect(o.challenge.word).not.toBe(o.challenge.ink)
      rng.mockReturnValueOnce(roll)
      respond('answer', o.challenge.word, o.id)
      respond('answer', o.challenge.word, o.id)
      expect(a.stats.iq).toBe(0)
      const stat = roll === 0.15 ? 'strength' : 'gold'
      expect(a.stats[stat]).toBe(defaults.startingStats[stat] + 10)
      expect(a.stats).not.toHaveProperty('strenght')
      expect(view()?.offer).toBeUndefined()
    },
  )
  it('rejects a conflicting ink tap and replies at the deadline', () => {
    const c = startChallenge('confusingColorTap', opts, 0, Math.random)
    if (c.kind !== 'confusingColorTap') throw Error()
    expect(answer(c, opts, 0, 0, c.ink)).toBe('lost')
    expect(answer(c, opts, 3000, 0, c.word)).toBe('lost')
  })
  it('waits for all seven cues and accepts only the right step', () => {
    const c = startChallenge('simonSays', opts, 10, () => 0)
    if (c.kind !== 'simonSays') throw Error()
    expect(c.respondAt).toBe(4210)
    answer(c, opts, 4209, 0, 0)
    expect(c.step).toBe(0)
    for (let i = 0; i < 6; i++) {
      expect(answer(c, opts, 4210, i, 0)).toBe('progress')
      expect(answer(c, opts, 4210, i, 0)).toBeUndefined()
      expect(c.step).toBe(i + 1)
    }
    expect(answer(c, opts, 5000, 6, 0)).toBe('won')
  })
  it('asks for distinct gestures, each on its own timer', () => {
    const c = startChallenge('bopIt', opts, 0, () => 0.5)
    if (c.kind !== 'bopIt') throw Error()
    expect(new Set(c.actions).size).toBe(5)
    c.actions.forEach((v, i) => {
      expect(c.until).toBe(2000 + i * 1500)
      expect(answer(c, opts, 1500 + i * 1500, i, v)).toBe(i === 4 ? 'won' : 'progress')
    })
  })
  it('ignores premature and duplicate bubble taps, and expires individual bubbles', () => {
    const c = startChallenge('popAllTheBubbles', opts, 0, () => 0.5)
    if (c.kind !== 'popAllTheBubbles') throw Error()
    answer(c, opts, 449, 0, 1)
    answer(c, opts, 449, 0, 0)
    answer(c, opts, 449, 0, 0)
    expect(c.popped.filter(Boolean)).toHaveLength(1)
    expect(expired(c, opts, 2449)).toBe(false)
    expect(expired(c, opts, 2450)).toBe(true)
    for (let i = 1; i < 10; i++) expect(answer(c, opts, i * 450, 0, i)).toBe(i === 9 ? 'won' : 'progress')
  })
})

describe('Relics and sensors', () => {
  it('allows both tasks during a round, respects IQ lock and subtracts only the bonus', () => {
    const { game, a, b, tick, view, emit } = fixture()
    game.acquire(a, 'rockTheBaby')
    game.acquire(a, 'rockTheBaby')
    game.acquire(a, 'battleCry')
    tick(40000, true)
    const tasks = view()!.tasks
    expect(tasks).toHaveLength(2)
    a.hasOrangeHead = true
    a.stats.iq = 0
    tick(43100, true)
    for (const { id } of tasks) for (const player of [b, a, a]) game.input(player, { op: 'complete', id })
    expect(emit.mock.calls).toEqual([
      ['relic.completed', { playerId: a.id, relicId: 'rockTheBaby' }],
      ['strength.gained', { playerId: a.id, gain: 8 }],
      ['relic.completed', { playerId: a.id, relicId: 'battleCry' }],
    ])
    expect(a.stats.iq).toBe(0)
    expect(a.stats.strength).toBe(9)
    a.stats.strength += 5
    tick(58100, true)
    expect(a.stats.strength).toBe(6)
    tick(78100, true)
    a.hasOrangeHead = false
    const id = view()!.tasks[0].id
    game.input(a, { op: 'complete', id })
    expect(a.stats.iq).toBe(0)
    tick(81100, true)
    game.input(a, { op: 'complete', id })
    expect(a.stats.iq).toBe(3)
    expect(emit).toHaveBeenCalledWith('iq.gained', { playerId: a.id, gain: 3 })
  })
  it('requires alternating motion across the configured duration', () => {
    const sample = rocking(defaults.relics.rockTheBaby)
    ;[10, 10, -12, 12, -10, 10].forEach((v, i) => expect(sample(v, i * 550).complete).toBeFalsy())
    expect(sample(10, 3100).complete).toBeFalsy()
    expect(sample(-10, 3300).complete).toBe(true)
  })
  it('rejects ordinary room levels and short spikes, recognizes a sustained burst', () => {
    expect(rmsDb(new Float32Array([1, -1]))).toBe(0)
    const sample = soundBurst(defaults.relics.battleCry)
    sample(-40, 0)
    sample(-20, 500)
    expect(sample(-30, 550).progress).toBe(0)
    for (let i = 0; i < 7; i++) expect(sample(-20, 600 + i * 50).complete).toBeFalsy()
    expect(sample(-20, 950).complete).toBe(true)
  })
  it('reports microphone denial without awarding anything and closes audio', async () => {
    const close = vi.fn(async () => {})
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: async () => {
          throw Error('denied')
        },
      },
    })
    vi.stubGlobal(
      'AudioContext',
      class {
        resume = async () => {}
        close = close
      },
    )
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    try {
      const report = vi.fn()
      startCry(defaults.relics.battleCry, () => 0, report)
      await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
      expect(report).toHaveBeenCalledWith({ status: 'Mic unavailable', progress: 0 })
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('validates exact setting paths before starting', () => {
    validateBonuses(defaults)
    const options = structuredClone(defaults)
    options.popups.bopIt.actionCount = 6
    expect(() => validateBonuses(options)).toThrow('popups.bopIt.actionCount')
    options.relics.battleCry.holdMs = 5800
    expect(() => validateBonuses(options)).toThrow('relics.battleCry.holdMs')
  })
})

it('preserves the attempt sequence and dragon order across simultaneous tasks and an interruption', () => {
  const { game, a, b, tick, options } = fixture()
  options.relics.battleCry.intervalSeconds = [0, 0]
  game.acquire(a, 'battleCry')
  a.stats.gold = b.stats.gold = options.balance.dragonPriceGold
  tick(0)
  const saved = game.checkpoint()
  expect(saved.tasks[0].active?.id).toBe(1)
  expect(saved.popup).toMatchObject({ owner: a.id, offer: { id: 2, kind: 'dragon' } })
  expect(saved.waitingForDragon).toEqual([b.id])
  game.dispose()
  const restored = createBonuses(
    { players: [a, b], genie: () => a.id, options, emit: vi.fn(), random: () => 0, now: () => 100 },
    saved,
  )
  restored.tick(true)
  restored.roundEnded([])
  restored.tick(false)
  expect(restored.checkpoint().popup).toMatchObject({ owner: b.id, offer: { id: 3, kind: 'dragon' } })
  restored.input(b, { op: 'buy', id: 3 })
  restored.tick(false)
  expect(restored.checkpoint().popup).toMatchObject({ owner: a.id, offer: { id: 4, kind: 'dragon' } })
  expect(saved.waitingForDragon).toEqual([b.id])
  restored.dispose()
})
