import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, type GameState } from '../src/gameState'
import { TestSession as Session } from './testSession'
import type { Runtime } from '../src/session'
import type { Game, Options, Round } from '../src/types'
import type { Snapshot } from '../src/messages'
import type { BonusView } from '../src/extras/host'
import { randomKinds } from '../src/extras/challenges'

const roster = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }))
const json = (state: GameState): GameState => JSON.parse(JSON.stringify(state))

function match(tune?: (options: Options) => void) {
  let time = 100
  let round: Round
  const options = structuredClone(defaults)
  options.popups.chancePerPlayerPercent = 0
  tune?.(options)
  const views = new Map<string, Snapshot>()
  const game: Game = {
    title: 'Test',
    instructions: 'Test',
    validate() {},
    controller: () => ({}),
    modifierOptions: () => [
      { id: 'one', label: 'First' },
      { id: 'two', label: 'Second' },
    ],
    start(r) {
      round = r
      return {}
    },
  }
  const random = vi.fn(() => 0)
  const runtime: Runtime = {
    games: { test: game, other: game },
    clock: () => time,
    random,
    screen: { replaceChildren() {} } as unknown as HTMLElement,
    changed() {},
    send(id, packet) {
      if (packet.type === 'state') views.set(id, structuredClone(packet))
    },
  }
  let s = new Session(createGame(roster, options, runtime), runtime)
  s.start()
  function advance(ms: number) {
    time += ms
    s.tick()
  }
  function expire() {
    advance(s.view().until - s.view().now())
  }
  function ready(id: string) {
    s.input(id, { type: 'ready', roundId: s.view().roundId })
  }
  function begin() {
    for (const { id } of roster) ready(id)
    expect(s.view().phase).toBe('playing')
    return round
  }
  function choose(id: string, slots = [0], confirm = true) {
    s.input(id, { type: 'choice', id: s.prompts.get(id)!.id, slots, confirm })
  }
  function resume(phase: GameState['phase'], arrange?: (state: GameState) => void) {
    expect(s.view().phase).toBe(phase)
    const state = json(s.checkpoint())
    arrange?.(state)
    const old = s.view().id
    s.dispose()
    time += 1000000
    views.clear()
    random.mockClear()
    s = new Session(state, runtime)
    s.start()
    expect(s.view().id).not.toBe(old)
    expect(random).not.toHaveBeenCalled()
    expect(json(s.checkpoint())).toEqual(state)
    return s
  }
  return {
    get s() {
      return s
    },
    runtime,
    random,
    views,
    advance,
    expire,
    ready,
    begin,
    choose,
    resume,
  }
}

it.each([
  [0, 140],
  [0.4, 100],
])('resolves simultaneous wishes independently of seat and lock order with draw %s', (draw, gold) => {
  function play(reverseSeats: boolean, reverseLocks: boolean, restore: boolean) {
    const m = match()
    m.expire()
    m.resume('ready', ({ players, wishes }) => {
      players[2].stats.iq = 0
      const pile = wishes.deck.draw
      function place(id: string, hand: number) {
        const at = pile.findIndex((c) => c.wishId === id)
        const top = pile.length - 1 - hand * defaults.deck.humanOfferSize
        ;[pile[at], pile[top]] = [pile[top], pile[at]]
      }
      place('freshlySqueezed', 0)
      place('middleManagement', 2)
    })
    m.begin().finish('humans')
    if (reverseSeats)
      m.resume('wish', ({ players }) => {
        ;[players[1], players[2]] = [players[2], players[1]]
      })
    const ids = reverseLocks ? ['d', 'c', 'b'] : ['b', 'c', 'd']
    m.random.mockClear()
    m.choose(ids[0])
    m.choose(ids[1])
    expect(m.random).not.toHaveBeenCalled()
    if (restore) m.resume('wish')
    m.random.mockReturnValueOnce(draw).mockReturnValueOnce(0).mockReturnValueOnce(0.75)
    m.choose(ids[2])
    const state = m.s.checkpoint()
    if (state.phase !== 'reveal') throw Error('Expected a reveal')
    expect(state.reveal.map((p) => p.name)).toEqual(reverseSeats ? ['c', 'b', 'd'] : ['b', 'c', 'd'])
    expect(state.players.find((p) => p.id === 'b')!.stats.gold).toBe(gold)
    expect(m.random()).toBe(0.75)
    m.s.dispose()
    return state.wishes
  }
  const expected = play(false, false, false)
  expect(play(true, false, false)).toEqual(expected)
  expect(play(false, true, true)).toEqual(expected)
  expect(play(true, true, true)).toEqual(expected)
})

it('continues through every intermission, reclaiming the same hands and resolving each set once', () => {
  const m = match()
  m.advance(125)
  m.resume('spin')
  for (let n = 1; n <= 2; n++) {
    if (n === 1) m.expire()
    m.ready('a')
    expect(m.resume('ready').view().ready.has('a')).toBe(true)
    const r = m.begin()
    expect(() => m.s.checkpoint()).toThrow(/running minigame/)
    r.finish('humans', (adjust) => {
      expect(() => m.s.checkpoint()).toThrow(/transition/)
      adjust('b', 'iq', -3)
    })
    m.choose('b')
    m.choose('d')
    m.choose('c', [1], false)
    const old = m.views.get('c')!.prompt!
    const saved = m.s.checkpoint()
    const drawn = saved.wishes.pending.flatMap((entry) => entry.hand ?? [])
    expect(drawn.length).toBe(3 * defaults.deck.humanOfferSize)
    m.resume('wish')
    expect(m.views.get('b')).toMatchObject({ iqChange: -3, prompt: { locked: true } })
    expect(m.views.get('c')!.prompt).toEqual({ ...old, id: expect.any(String) })
    m.s.input('c', { type: 'choice', id: old.id, slots: [0], confirm: true })
    expect(m.s.view().phase).toBe('wish')
    m.choose('c', [1])
    expect(m.s.checkpoint().wishes.deck.discard.slice(-drawn.length)).toEqual(drawn)
    m.resume('reveal')
    m.expire()
    if (n === 2) break
    m.choose('a', [1], false)
    const vote = m.s.checkpoint()
    if (vote.phase !== 'vote') throw Error('Expected a vote')
    vote.ballots[1].label = 'Wrong effect'
    expect(() => new Session(vote, m.runtime)).toThrow('ballot labels')
    m.resume('vote')
    m.choose('a', [1])
    expect(m.s.view().humanWins).toBe(n)
    expect(m.s.view().modifier?.id).toBe('two')
  }
  m.choose('b')
  m.resume('relic')
  m.choose('d')
  m.choose('c')
  expect(m.s.players.slice(1).map((p) => p.relicIds.length)).toEqual([1, 1, 1])
  m.resume('spin')
  m.expire()
  expect(m.s.view()).toMatchObject({ set: 2, number: 3, humanWins: 0, genieWins: 0, phase: 'ready' })
  for (const p of m.s.players) if (p.id !== m.s.view().genie) p.hasOrangeHead = true
  m.s.tick()
  m.resume('victory')
  m.advance(60000)
  expect(m.s.view().phase).toBe('victory')
})

it('preserves a paused deadline, a two-card draft and a Genie offer without drawing again', () => {
  const m = match()
  m.expire()
  m.s.players[1].hasOrangeHead = true
  m.begin().finish('humans')
  m.choose('b', [1], false)
  m.advance(1000)
  m.s.connections(new Set(['a', 'b']))
  const remaining = m.s.view().until - m.s.view().now()
  m.resume('wish')
  m.advance(60000)
  expect(m.s.view().until - m.s.view().now()).toBe(remaining)
  m.s.connections(new Set(['a', 'b', 'c', 'd']))
  expect(m.views.get('b')?.prompt).toMatchObject({ draft: [1], picks: 2 })
  m.advance(remaining - 1)
  expect(m.s.view().phase).toBe('wish')
  m.advance(1)
  expect(m.s.players[1].wishIds).toHaveLength(2)
  m.expire()
  m.expire()
  m.begin().finish('genie')
  const original = m.s.wishes.offers()[0]
  expect(m.s.checkpoint().wishes.pending).toEqual([
    {
      playerId: original.playerId,
      ids: original.cards.map((c) => c.id),
      wingdings: original.cards.map((c) => c.wingdings),
    },
  ])
  m.resume('wish')
  expect(m.s.wishes.offers()).toEqual([original])
  const before = m.s.checkpoint().wishes.deck.draw.length
  m.choose(m.s.view().genie)
  expect(m.s.checkpoint().wishes.deck.draw).toHaveLength(before + 1)
})

it('preserves stacked wish progress across restore and reconnect', () => {
  const m = match()
  const p = m.s.players[0]
  for (const id of ['employeeOfTheMonth', 'theComebackKid', 'thoughtsAndPrayers']) m.s.wishes.grant(p, id)
  const lost = { winners: ['b', 'c'], losers: ['a'] }
  for (let i = 0; i < 2; i++) {
    m.s.bus.emit('relic.completed', { playerId: 'a' })
    m.s.bus.emit('round.ended', lost)
  }
  m.expire()
  m.s.wishes.grant(p, 'employeeOfTheMonth')
  m.resume('ready')
  m.ready('a')
  m.s.connections(new Set(['b', 'c']))
  m.resume('ready')
  m.s.connections(new Set(['a', 'b', 'c', 'd']))
  expect(m.views.get('a')!.ready).toBe(false)
  m.s.bus.emit('relic.completed', { playerId: 'a' })
  m.s.bus.emit('round.ended', lost)
  m.s.bus.emit('round.ended', { winners: ['a'], losers: ['b', 'c'] })
  expect(m.s.view().humanity).toBe(2)
  expect(m.s.players[0].stats).toMatchObject({
    strength: defaults.startingStats.strength + defaults.wishes.theComebackKid.strength,
    piousness: defaults.startingStats.piousness + defaults.wishes.thoughtsAndPrayers.piousness,
  })
})

it('restores an active relic, its expiring boost and a wager against the new player objects', () => {
  const m = match((o) => {
    o.popups.chancePerPlayerPercent = 100
    o.relics.battleCry.intervalSeconds = [4, 4]
  })
  m.s.bonus.acquire(m.s.players[0], 'battleCry')
  m.advance(5000)
  m.resume('ready')
  const bonus = () => m.views.get('a')!.bonus as BonusView
  const send = (data: unknown) => m.s.input('a', { type: 'bonus', session: m.s.view().id, data })
  send({ op: 'bet', id: bonus().offer!.id, value: 20 })
  m.advance(1000)
  send({ op: 'complete', id: bonus().tasks[0].id })
  const until = bonus().boostUntil!
  m.resume('ready')
  expect(m.s.players[0].stats).toMatchObject({ gold: 80, strength: 9 })
  m.begin().finish('humans')
  expect(m.s.players[0].stats.gold).toBe(120)
  m.resume('wish')
  m.advance(until - m.s.view().now())
  expect(m.s.players[0].stats.strength).toBe(1)
  expect(m.s.players[0].stats.gold).toBe(120)
})

it('continues a partially answered private popup and only pays it once', () => {
  const m = match((o) => {
    o.popups.chancePerPlayerPercent = 100
    for (const key of randomKinds) o.popups[key].weight = Number(key === 'bopIt')
  })
  m.advance(5000)
  const send = (data: unknown) => m.s.input('a', { type: 'bonus', session: m.s.view().id, data })
  const offer = () => (m.views.get('a')!.bonus as BonusView).offer!
  const id = offer().id
  send({ op: 'start', id })
  const active = offer()
  if (active.kind !== 'bopIt' || active.challenge?.kind !== 'bopIt') throw Error('Missing challenge')
  const actions = active.challenge.actions
  const answer = (step: number) => send({ op: 'answer', id, step, value: actions[step] })
  answer(0)
  m.resume('ready')
  expect(m.views.get('b')!.bonus).toBeUndefined()
  expect(offer()).toMatchObject({ challenge: { step: 1 } })
  for (let i = 1; i < actions.length; i++) answer(i)
  answer(actions.length - 1)
  expect(m.s.players[0].stats.iq).toBe(100 + defaults.popups.bopIt.randomStatBonus)
  expect(m.s.view()).toMatchObject({ genieousness: 0, humanity: 0 })
})

it('can start independent scenarios from plain data without sharing a live roster or options', () => {
  const m = match()
  const state = json(m.s.checkpoint())
  state.game = 'other'
  state.players[1].hasOrangeHead = true
  state.players[1].stats.iq = 0
  const copy = new Session(state, m.runtime)
  copy.start()
  copy.players[1].stats.iq = 100
  expect(copy.players[1].stats.iq).toBe(0)
  copy.options.wheel.spinSeconds = 123
  copy.players[1].stats.gold = 0
  expect(state.players[1].stats.gold).toBe(100)
  expect(state.options.wheel.spinSeconds).toBe(defaults.wheel.spinSeconds)
  expect(m.s.view().game).toBe('test')
  expect(copy.view().game).toBe('other')
  expect(() => new Session({ ...state, phase: 'playing' } as unknown as GameState, m.runtime)).toThrow(
    /running minigame/,
  )
  copy.dispose()
  expect(() => copy.checkpoint()).toThrow(/disposed/)
})

it('keeps the last half second of a wish through a delayed start', () => {
  const m = match()
  m.expire()
  m.begin().finish('humans')
  m.advance(m.s.view().until - m.s.view().now() - 500)
  const saved = json(m.s.checkpoint())
  m.s.dispose()
  let wall = 0
  const s = new Session(saved, { ...m.runtime, clock: () => wall })
  wall += 2000
  s.start()
  expect(s.view().until - s.view().now()).toBe(500)
  wall += 499
  s.tick()
  expect(s.view().phase).toBe('wish')
  wall++
  s.tick()
  expect(s.view().phase).toBe('reveal')
  s.dispose()
})

it('restores a private partner draft and keeps exactly one permanent point per Battle Cry', () => {
  const m = match((o) => {
    o.relics.battleCry.intervalSeconds = [1, 1]
  })
  m.expire()
  m.s.bonus.acquire(m.s.players[1], 'battleCry')
  m.random.mockReturnValue(0.999)
  const round = m.begin()
  round.result!('One point ahead')
  round.finish('genie')
  expect(m.s.checkpoint()).toMatchObject({ phase: 'wish', summary: 'One point ahead' })
  expect(m.s.checkpoint()).not.toHaveProperty('reveal')
  expect(m.resume('wish').view().summary).toBe('One point ahead')
  expect(m.s.wishes).not.toHaveProperty('pending')
  expect(m.s.wishes).not.toHaveProperty('resolve')
  const [offer] = m.s.wishes.offers()
  expect(offer.playerId).toBe('a')
  const slot = offer.cards.findIndex((c) => c.id === 'myNakama')
  expect(slot).toBeGreaterThanOrEqual(0)
  m.choose('a', [slot])
  expect(m.s.view().phase).toBe('partner')
  expect(m.views.get('b')!.prompt).toBeUndefined()
  expect(m.views.get('a')!.prompt?.items.map((i) => i.name)).toEqual(['b', 'c', 'd'])
  m.choose('a', [0], false)
  const old = m.views.get('a')!.prompt!.id
  const pending = m.s.checkpoint()
  expect(pending).not.toHaveProperty('summary')
  expect(m.s.view().reveal).toEqual([])
  if (pending.phase !== 'partner') throw Error('Expected a partner choice')
  const upcoming = structuredClone(pending.reveal)
  expect(upcoming).toEqual([{ name: 'a', cards: ['My Nakama'] }])
  m.resume('partner')
  m.s.input('a', { type: 'choice', id: old, slots: [1], confirm: true })
  expect(m.views.get('a')!.prompt?.draft).toEqual([0])
  m.choose('a', [0])
  expect(m.s.view().phase).toBe('reveal')
  expect(m.resume('reveal').view().reveal).toEqual(upcoming)
  expect(m.views.get('a')!.wishes[0].text).toContain('Partner: b')
  const cry = () => {
    const task = (m.views.get('b')!.bonus as BonusView).tasks[0]
    const msg = { type: 'bonus', session: m.s.view().id, data: { op: 'complete', id: task.id } }
    m.s.input('b', msg)
    m.s.input('b', msg)
  }
  m.expire()
  expect(m.s.checkpoint()).not.toHaveProperty('reveal')
  expect(m.s.checkpoint()).not.toHaveProperty('summary')
  m.advance(1000)
  cry()
  expect(m.s.players[1].stats.strength).toBe(9)
  expect(m.s.players[0].stats).toMatchObject({ strength: 2, iq: 100 })
  m.resume('vote')
  m.advance(15001)
  expect(m.s.players[1].stats.strength).toBe(1)
  expect(m.s.players[0].stats.strength).toBe(2)
  m.advance(1000)
  cry()
  expect(m.s.players[0].stats).toMatchObject({ strength: 3, iq: 99 })
  m.resume('vote')
  expect(m.s.checkpoint().wishes.activations[0].partnerId).toBe('b')
  m.s.dispose()

  const timed = new Session(pending, m.runtime)
  timed.start()
  m.advance(timed.view().until - timed.view().now())
  timed.tick()
  expect(timed.checkpoint().wishes.activations[0].partnerId).toBe('b')
  timed.dispose()
})
