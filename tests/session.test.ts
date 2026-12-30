import { describe, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { validateOptions } from '../src/catalog'
import { TestSession as Session } from './testSession'
import { createGame } from '../src/gameState'
import { drawVote, relicOffer } from '../src/prompts'
import type { Game, Options, Round, RoundEffect, Side } from '../src/types'
import type { HostPacket, Snapshot } from '../src/messages'
import type { BonusView } from '../src/extras/host'
import { symbols } from '../src/wishes'
import type { PickEvent } from '../src/wishes/catalog'

const perks = [
  { id: 'extra', label: 'Extra turn' },
  { id: 'fast', label: 'Move faster' },
]

function game(overrides: Partial<Game> = {}): Game {
  return {
    title: 'Test game',
    instructions: 'Play',
    validate() {},
    controller: () => ({}),
    start: () => ({}),
    ...overrides,
  }
}

// Simulate only the screen, wire, clock and games. Exercise the actual host,
// wish deck, event bus, recurring tasks, choice validation and timeouts.
function setup(count = 3, games: Record<string, Game> = { test: game() }, tune?: (options: Options) => void) {
  const options = structuredClone(defaults)
  options.popups.chancePerPlayerPercent = 0
  tune?.(options)
  const roster = Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: 'Seat ' + i }))
  let wall = 12345
  const random = vi.fn(() => 0)
  const clear = vi.fn()
  const rounds: Round[] = []
  const states = new Map<string, Snapshot>()
  const send = vi.fn((id: string, packet: HostPacket, _delivery?: string) => {
    // Copy wire data before any further draft edits or stat writes.
    if (packet.type === 'state') states.set(id, structuredClone(packet))
  })
  const session = new Session(createGame(roster, options, { games, random }), {
    screen: { replaceChildren: clear } as unknown as HTMLElement,
    games: Object.fromEntries(
      Object.entries(games).map(([key, g]) => [
        key,
        {
          ...g,
          start(round: Round) {
            rounds.push(round)
            return g.start(round)
          },
        },
      ]),
    ),
    send,
    changed: vi.fn(),
    clock: () => wall,
    random,
  })
  session.start()
  function advance(ms: number, tick = true) {
    wall += ms
    if (tick) session.tick()
  }
  function expire() {
    expect(session.view().until).toBeGreaterThan(session.view().now())
    advance(session.view().until - session.view().now())
  }
  function ready(id: string, roundId = session.view().roundId) {
    session.input(id, { type: 'ready', roundId })
  }
  function begin() {
    if (session.view().phase === 'spin') expire()
    expect(session.view().phase).toBe('ready')
    roster.forEach((p) => ready(p.id))
    return rounds.at(-1)!
  }
  function connected(...absent: string[]) {
    session.connections(new Set(roster.map((p) => p.id).filter((id) => !absent.includes(id))))
  }
  function pick(id: string, slots: number[], confirm = true, promptId = session.prompts.get(id)?.id) {
    session.input(id, { type: 'choice', id: promptId, slots, confirm })
  }
  function lockAll() {
    for (const [id, prompt] of [...session.prompts])
      pick(
        id,
        prompt.items.slice(0, prompt.picks).map((_, i) => i),
      )
  }
  function finish(side: Side) {
    begin().finish(side)
    lockAll()
    expect(session.view().phase).toBe('reveal')
    expire()
    expect(session.view().phase).toBe('spin')
    expire()
  }
  return {
    s: session,
    random,
    rounds,
    send,
    clear,
    state: (id: string) => states.get(id)!,
    advance,
    expire,
    ready,
    begin,
    connected,
    pick,
    lockAll,
    finish,
  }
}

describe('Session lifecycle', () => {
  it('shows the actual personal IQ change after clamping and keeps it across a private rejoin', () => {
    const { begin, state, connected, s } = setup(2)
    s.players[1].stats.iq = 2
    const round = begin()
    round.finish('humans', (adjust) => {
      for (const p of round.players) adjust(p.id, 'iq', -5)
    })
    expect(state('p0').iqChange).toBe(-5)
    expect(state('p1').iqChange).toBe(-2)
    connected('p1')
    connected()
    expect(state('p1').iqChange).toBe(-2)
  })
  it('validates the wheel, choice settings and each game before play', () => {
    expect(() => validateOptions(defaults)).not.toThrow()
    expect(() => validateOptions(defaults, {})).toThrow(/wheel/)
    for (const key of ['timeoutSeconds', 'relicOfferSize'] as const) {
      const options = structuredClone(defaults)
      options.choices[key] = -1
      expect(() => validateOptions(options)).toThrow('choices.' + key)
    }
    const options = structuredClone(defaults)
    options.wheel.spinSeconds = -1
    expect(() => validateOptions(options)).toThrow('wheel.spinSeconds')
    const validate = vi.fn()
    validateOptions(defaults, { added: game({ validate }) })
    expect(validate).toHaveBeenCalledExactlyOnceWith(defaults)
  })

  it('requires 2–8 unique seats and initializes every player from the same settings', () => {
    expect(() => setup(1)).toThrow()
    expect(() => setup(9)).toThrow()
    const { s, send, state } = setup(8, undefined, (o) => {
      o.startingStats.iq = 47
      o.wheel.spinSeconds = 2
    })
    const seat = { id: 'same', name: 'Chris' }
    expect(() => createGame([seat, seat], s.options, { games: { test: game() } })).toThrow()
    expect(s.view().until - s.view().now()).toBe(2000)
    for (const p of s.players) {
      expect(p.stats).toEqual(s.options.startingStats)
      expect(send).toHaveBeenCalledWith(p.id, { type: 'init', session: s.view().id, options: s.options })
      expect(state(p.id)).toMatchObject({ phase: 'spin', game: '', player: { id: p.id } })
    }
  })

  it('gates start, separates messages from events and accepts just one finish despite a reentrant callback', () => {
    const input = vi.fn(),
      stop = vi.fn()
    const h = setup(2, {
      test: game({
        start: (r) => {
          r.send('p1', { secret: true }, 'fast')
          return { input, stop }
        },
      }),
    })
    const { s, send, rounds, ready } = h
    const ended = vi.fn(),
      scored = vi.fn(),
      rejected = vi.fn()
    s.bus.on('round.ended', ended)
    s.bus.on('set.scored', scored)
    const id = s.view().roundId
    const move = { type: 'control', roundId: id, data: 'round.ended' }
    ready('p1')
    h.expire()
    ready('p0')
    ready('p0')
    ready('p1', 'old')
    ready('outsider')
    s.input('p0', move)
    expect(rounds).toHaveLength(0)
    ready('p1')
    ready('p1')
    expect(rounds).toHaveLength(1)
    const first = rounds[0]
    expect(send.mock.calls.filter(([, p]) => p.type === 'control')).toEqual([
      ['p1', { type: 'control', roundId: id, data: { secret: true } }, 'fast'],
    ])
    for (const bad of [null, [], 0, 'round.ended', { ...move, roundId: 'old' }]) s.input('p0', bad)
    s.input('outsider', move)
    s.input('p1', { ...move, from: 'p0' })
    expect(input).toHaveBeenCalledExactlyOnceWith('p1', 'round.ended')
    expect(ended).not.toHaveBeenCalled()
    const fact = vi.fn()
    s.bus.on('minigame.custom.penalty', fact)
    const accepted = vi.fn((adjust: Parameters<RoundEffect>[0]) => {
      expect(ended).not.toHaveBeenCalled()
      adjust(first.players[1].id, 'iq', -100)
      first.emit('custom.penalty', 100)
      first.finish('genie', rejected)
    })
    first.finish('draw' as Side, rejected)
    first.finish('humans', accepted)
    first.finish('genie', rejected)
    first.emit('custom.penalty', 101)
    expect(fact).toHaveBeenCalledExactlyOnceWith(100)
    expect(accepted).toHaveBeenCalledOnce()
    expect(ended).toHaveBeenCalledExactlyOnceWith({ winners: ['p1'], losers: ['p0'] })
    expect(stop).toHaveBeenCalledOnce()
    expect(h.clear).toHaveBeenCalledOnce()
    expect(scored).not.toHaveBeenCalled()
    expect(s.prompts.get('p1')!.items.every((c) => c.rarity === 'head')).toBe(true)
    expect(rejected).not.toHaveBeenCalled()
    s.dispose()
    first.finish('humans', rejected)
    expect(rejected).not.toHaveBeenCalled()
  })

  it('rejects old inputs, callbacks, private output and events in back-to-back rounds of one game', () => {
    const input = vi.fn()
    const { s, send, rounds, finish, begin } = setup(2, { test: game({ start: () => ({ input }) }) })
    const old = s.view().roundId
    const event = vi.fn()
    s.bus.on('minigame.odd.event', event)
    finish('genie')
    expect(s.view().genieWins).toBe(1)
    expect(s.view().roundId).not.toBe(old)
    const current = begin()
    send.mockClear()
    s.input('p0', { type: 'control', roundId: old, data: 'stale' })
    rounds[0].send('p1', 'stale')
    rounds[0].emit('odd.event', 'stale')
    rounds[0].finish('humans', event)
    expect(send).not.toHaveBeenCalled()
    expect(event).not.toHaveBeenCalled()
    expect(input).not.toHaveBeenCalled()
    current.emit('odd.event', 4)
    expect(event).toHaveBeenCalledExactlyOnceWith(4)
    expect(s.view().phase).toBe('playing')
  })

  it('keeps minigame facts separate from relic and scoring events, including during finish', () => {
    const { s, begin } = setup(2)
    const player = s.players[0]
    s.wishes.grant(player, 'employeeOfTheMonth')
    const before = player.stats.genieousness
    const ended = vi.fn(),
      fact = vi.fn()
    s.bus.on('round.ended', ended)
    s.bus.on('minigame.relic.completed', fact)
    const round = begin()
    const report = () => round.emit('relic.completed', { playerId: player.id, relicId: 'battleCry' })
    const required = defaults.wishes.employeeOfTheMonth.tasksRequired
    for (let i = 1; i < required; i++) report()
    round.emit('round.ended', { winners: [], losers: [] })
    round.finish('humans', report)
    expect(fact).toHaveBeenCalledTimes(required)
    expect(ended).toHaveBeenCalledExactlyOnceWith({ winners: ['p1'], losers: ['p0'] })
    expect(player.stats.genieousness).toBe(before)
    s.dispose()
  })

  it('isolates starting conditions and expires the accepted result callback', () => {
    const { s, begin, lockAll, expire } = setup(2)
    const first = begin()
    const player = s.players[1]
    const start = first.players[1].stats.iq
    player.stats.iq += 3
    expect(first.players[1].stats.iq).toBe(start)
    let late!: Parameters<RoundEffect>[0]
    first.finish('humans', (adjust) => {
      late = adjust
      adjust(player.id, 'iq', -5)
    })
    expect(player.stats.iq).toBe(start - 2)
    lockAll()
    expire()
    begin()
    const before = player.stats.iq
    late(player.id, 'iq', -50)
    expect(player.stats.iq).toBe(before)
  })

  it('cleans up a game that finishes synchronously in start', () => {
    const stop = vi.fn()
    const { s, begin } = setup(2, {
      test: game({
        start(r) {
          r.finish('genie')
          return { stop }
        },
      }),
    })
    begin()
    expect(s.view().phase).toBe('wish')
    s.dispose()
    s.dispose()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('freezes the round until every returning phone is ready and restores each controller once', () => {
    const paused = vi.fn(),
      input = vi.fn(),
      event = vi.fn()
    const reconnect = vi.fn()
    const { s, begin, ready, rounds, advance, connected, send } = setup(3, {
      test: game({
        start: (r) => ({
          paused,
          input,
          reconnect(id) {
            reconnect(id)
            r.send(id, { remaining: 3 })
          },
        }),
      }),
    })
    const r = begin()
    s.bus.on('minigame.signal', event)
    advance(1500)
    connected('p1', 'p2')
    advance(80000)
    expect(r.now()).toBe(1500)
    s.input('p0', { type: 'control', roundId: s.view().roundId, data: 'move' })
    ready('p2')
    r.finish('genie', event)
    r.emit('signal')
    expect(event).not.toHaveBeenCalled()
    expect(input).not.toHaveBeenCalled()
    connected('p2')
    ready('p1')
    ready('p1')
    connected()
    expect(s.view().paused).toBe(true)
    expect(s.view().waiting.map((p) => p.id)).toEqual(['p2'])
    ready('p2')
    expect(reconnect.mock.calls).toEqual([['p1'], ['p2']])
    expect(send).toHaveBeenCalledWith(
      'p2',
      { type: 'control', roundId: s.view().roundId, data: { remaining: 3 } },
      undefined,
    )
    expect(paused.mock.calls).toEqual([[true], [false]])
    expect(rounds).toHaveLength(1)
    advance(125)
    expect(r.now()).toBe(1625)
    s.input('p0', { type: 'control', roundId: s.view().roundId, data: 'move' })
    expect(input).toHaveBeenCalledExactlyOnceWith('p0', 'move')
    r.finish('genie')
    expect(s.view().phase).toBe('wish')
  })
})

describe('Buying wish copies', () => {
  it('confirms one paid copy of an owned wish before Ready and preserves progress', () => {
    const h = setup(3, undefined, (o) => {
      o.startingStats.gold = 1200
    })
    const { s, state, expire, connected } = h
    const [genie, a] = s.players
    const wishId = 'employeeOfTheMonth'
    s.wishes.grant(a, wishId)
    s.wishes.grant(genie, wishId)
    const task = () => s.bus.emit('relic.completed', { playerId: a.id })
    task()
    task()
    const picked = vi.fn()
    s.bus.on('wish.chosen', picked)
    expect(state(a.id).copyOffer).toBeUndefined()
    expire()
    const purchase = state(a.id).copyOffer!
    expect(purchase).toMatchObject({ remaining: 1, price: 500 })
    expect(state('p2').copyOffer).toBeUndefined()
    const request = { type: 'copy', id: purchase.id, wishId }
    s.input(genie.id, request)
    s.input(a.id, { ...request, wishId: 'leftmostWish' })
    s.input(a.id, { ...request, wishId: 'bigOrangeHead' })
    connected('p2')
    s.input(a.id, request)
    connected()
    h.advance(90000)
    expect(a.stats.gold).toBe(1200)
    expect(genie.stats.gold).toBe(1200)
    s.input(a.id, request)
    s.input(a.id, request)
    connected(a.id)
    connected()
    s.input(a.id, request)
    expect(state(a.id).player.stats.gold).toBe(700)
    expect(state(a.id).copyOffer).toBeUndefined()
    expect(state(a.id).player.wishIds).toEqual([wishId, wishId])
    expect(state(a.id).wishes).toHaveLength(1)
    expect(picked).not.toHaveBeenCalled()
    task()
    expect(a.stats.genieousness).toBe(2)
    h.finish('genie')
    const next = state(a.id).copyOffer!
    expect(next.id).not.toBe(request.id)
    s.input(a.id, request)
    h.ready(a.id)
    connected(a.id)
    connected()
    s.input(a.id, { ...request, id: next.id })
    expect(state(a.id).copyOffer).toBeUndefined()
    expect(a.stats.gold).toBe(700)
  })

  it('rechecks funds, uses a fresh receipt for each configured purchase and does not overdraw', () => {
    const { s, state, expire } = setup(2, undefined, (o) => {
      o.balance.wishCopyPriceGold = 35
      o.balance.wishCopiesPerRound = 3
    })
    const a = s.players[1]
    const wishId = 'leftmostWish'
    s.wishes.grant(a, wishId)
    expire()
    const buy = () => {
      const { id } = state(a.id).copyOffer!
      s.input(a.id, { type: 'copy', id, wishId })
      s.input(a.id, { type: 'copy', id, wishId })
    }
    buy()
    expect(state(a.id).copyOffer?.remaining).toBe(2)
    buy()
    buy()
    expect(a.stats.gold).toBe(30)
    expect(a.wishIds).toHaveLength(3)
    expect(a.stats.iq).toBe(100)
    expect(state(a.id).copyOffer?.remaining).toBe(1)
  })
})

describe('Private choices, clocks and persistent effects', () => {
  it('allows two distinct copies of the same wish and ignores retransmitted confirmation', () => {
    const { s, begin, pick } = setup(3, undefined, (o) => {
      o.deck.humanOfferSize = 16
    })
    const [, a, b] = s.players
    a.hasOrangeHead = true
    begin().finish('humans')
    const offer = s.prompts.get(a.id)!
    const names = offer.items.map((c) => c.name)
    const second = names.findIndex((name, i) => names.indexOf(name) < i)
    expect(second).toBeGreaterThan(0)
    const first = names.indexOf(names[second])
    pick(a.id, [first, first])
    expect(offer.locked).toBe(false)
    pick(a.id, [second, first])
    expect(offer.draft).toEqual([first, second])
    pick(a.id, [second, first])
    pick(b.id, [0])
    pick(a.id, [second, first], true, offer.id)
    expect(a.wishIds).toHaveLength(2)
    expect(a.wishIds[0]).toBe(a.wishIds[1])
  })

  it('restores the same draft on reconnect and reveals all selections only after the last lock', () => {
    const { s, begin, state, pick, advance, connected } = setup(3)
    const [, a, b] = s.players
    begin().finish('humans')
    const one = state(a.id).prompt!,
      two = state(b.id).prompt!
    expect(one.id).not.toBe(two.id)
    expect(state(s.view().genie).prompt).toBeUndefined()
    expect(s.view().until - s.view().now()).toBe(30000)
    pick(a.id, [0], false)
    pick(a.id, [2], false)
    pick(b.id, [0], true, one.id)
    for (const slots of [[-1], [3], [1.5], ['0'], [0, 1], [], null])
      s.input(a.id, { type: 'choice', id: one.id, slots, confirm: true })
    expect(state(b.id).prompt).toEqual(two)
    expect(s.prompts.get(a.id)).toEqual({ ...one, draft: [2] })
    advance(9000)
    connected(a.id)
    advance(60000)
    pick(b.id, [0])
    expect(s.prompts.get(b.id)).toEqual(two)
    connected()
    const back = state(a.id)
    expect(back.until - back.now).toBe(21000)
    expect(back.prompt).toEqual({ ...one, draft: [2] })
    pick(a.id, [2])
    pick(a.id, [1])
    expect(s.view().reveal).toEqual([])
    expect(a.wishIds).toEqual([])
    pick(b.id, [1])
    pick(b.id, [1], true, two.id)
    // With this deterministic RNG every card is scrambled. Only the
    // server learns the identity until all players lock their choices.
    const revealed = [a, b].map((p) => s.wishes.describe(p.wishIds[0]))
    for (const [index, item] of [one.items[2], two.items[1]].entries()) {
      const card = revealed[index]
      expect(item).not.toHaveProperty('id')
      expect(item).toMatchObject({ wingdings: true, name: symbols(card.name), text: symbols(card.text) })
      expect(JSON.stringify(item)).not.toContain(card.name)
    }
    expect(s.view().reveal).toEqual([
      { name: a.name, cards: [revealed[0].name] },
      { name: b.name, cards: [revealed[1].name] },
    ])
    for (const p of [a, b]) expect(p.wishIds).toHaveLength(1)
  })

  it('gives two picks only on future offers, preserving a valid partial draft as the timeout wins a race', () => {
    const { s, finish, begin, pick, advance, state } = setup(3)
    const [, a, b] = s.players
    a.stats.iq = 0
    finish('humans')
    expect(a.hasOrangeHead).toBe(true)
    expect(a.wishIds).toHaveLength(0)
    begin().finish('humans')
    const prompt = s.prompts.get(a.id)!
    expect(prompt.picks).toBe(2)
    expect(prompt.items.every((item) => item.wingdings && item.rarity !== 'head')).toBe(true)
    pick(a.id, [2], false)
    pick(a.id, [0, 0])
    pick(a.id, [0])
    expect(prompt.draft).toEqual([2])
    const selected: PickEvent[] = []
    s.bus.on<PickEvent>('wish.chosen', (e) => selected.push(e))
    advance(30000, false)
    pick(a.id, [0, 1])
    pick(a.id, [0, 1], true, prompt.id)
    expect(selected.map((e) => [e.playerId, e.slot])).toEqual([
      [a.id, 0],
      [a.id, 2],
      [b.id, 0],
    ])
    expect(a.wishIds).toHaveLength(2)
    const inventory = state(a.id).wishes
    expect(inventory.length).toBeGreaterThan(0)
    for (const item of inventory) {
      const card = s.wishes.describe(item.id)
      expect(item.wingdings).toBe(true)
      expect(item.text).toBe(symbols(card.text))
      expect(item.name).toBe(symbols(card.name))
    }
    expect(s.view().phase).toBe('reveal')
  })

  it('keeps a real relic task live across a game, a wish offer and a pause without double paying', () => {
    const { s, begin, connected, advance, state } = setup(3)
    const a = s.players[1]
    const r = begin()
    s.bonus.acquire(a, 'rockTheBaby')
    advance(35000)
    const task = (state(a.id).bonus as BonusView).tasks[0]
    expect(task.kind).toBe('rockTheBaby')
    r.finish('humans')
    advance(2000)
    connected('p2')
    advance(90000)
    const complete = { type: 'bonus', session: s.view().id, data: { op: 'complete', id: task.id } }
    s.input(a.id, complete)
    connected()
    expect((state(a.id).bonus as BonusView).tasks[0]).toEqual(task)
    advance(1000)
    s.input('p2', complete)
    s.input(a.id, { ...complete, session: 'old' })
    expect(a.stats.iq).toBe(100)
    s.input(a.id, complete)
    s.input(a.id, complete)
    expect(a.stats.iq).toBe(103)
    expect(s.view().phase).toBe('wish')
    expect(s.view().until - s.view().now()).toBe(27000)
  })
})

describe('Wheel and extensions', () => {
  it('routes unrelated inputs across three games, consulting only the upcoming game for modifiers', () => {
    const first = vi.fn(() => perks)
    const second = vi.fn(() => perks)
    const third = vi.fn(() => [])
    const games = {
      grid: game({
        modifierOptions: first,
        start: (r) => ({
          input(id, move) {
            if (id === r.genieId && move === 'a6') r.finish('genie')
          },
        }),
      }),
      taps: game({
        modifierOptions: second,
        start: (r) => ({
          input(id, score) {
            if (id !== r.genieId && score === 17) r.finish('humans')
          },
        }),
      }),
      rhythm: game({
        modifierOptions: third,
        start: (r) => ({
          input(id, beat) {
            r.send(id, { echo: beat })
          },
        }),
      }),
    }
    const { s, begin, random, lockAll, expire, pick, send } = setup(2, games)
    const a = s.players[1]
    s.wishes.grant(a, 'theComebackKid')
    s.wishes.grant(a, 'theComebackKid')
    const play = (id: string, data: unknown) =>
      s.input(id, { type: 'control', roundId: s.view().roundId, data })
    begin()
    play(s.view().genie, 'a6')
    lockAll()
    random.mockReturnValue(0.5)
    expire()
    expect(s.view().game).toBe('taps')
    expect(second).not.toHaveBeenCalled()
    expire()
    expect(second).toHaveBeenCalledExactlyOnceWith('humans')
    expect(s.view().genieWins).toBe(0)
    pick(a.id, [1])
    expect(s.view().genieWins).toBe(1)
    expect(begin().modifier).toMatchObject({ id: 'fast', side: 'humans' })
    play(a.id, 17)
    expect(a.stats.strength).toBe(5)
    lockAll()
    random.mockReturnValue(0.99999)
    expire()
    expire()
    expect(s.view().game).toBe('rhythm')
    expect(first).not.toHaveBeenCalled()
    expect(third).toHaveBeenCalledExactlyOnceWith('genie')
    expect(s.view().phase).toBe('ready')
    expect(begin().modifier).toBeUndefined()
    const beat = [0, 90, { rest: true }]
    play(a.id, beat)
    expect(send).toHaveBeenCalledWith(
      a.id,
      { type: 'control', roundId: s.view().roundId, data: { echo: beat } },
      undefined,
    )
  })

  it('samples ballots proportionally, including the exact 3:1 boundary', () => {
    const votes = { a: 'extra', b: 'extra', c: 'extra', d: 'fast' }
    expect([0, 0.25, 0.5, 0.749999, 0.75, 0.999999].map((roll) => drawVote(votes, () => roll))).toEqual([
      'extra',
      'extra',
      'extra',
      'extra',
      'fast',
      'fast',
    ])
  })

  it('times out missing votes, keeps the latest draft and applies the minority wish before scoring', () => {
    const { s, finish, pick, expire, begin } = setup(5, { test: game({ modifierOptions: () => perks }) })
    const voter = s.players[4]
    voter.stats.luck = 10000
    s.wishes.grant(voter, 'iVotedForTheOtherOne')
    finish('genie')
    const drawn = vi.fn()
    s.bus.on('modifier.drawn', drawn)
    const old = s.prompts.get(voter.id)!.id
    pick(voter.id, [0], false)
    pick(voter.id, [1], false)
    pick('p1', [0])
    expect(s.view().until - s.view().now()).toBe(30000)
    expire()
    pick(voter.id, [0], true, old)
    expect(drawn).toHaveBeenCalledExactlyOnceWith({
      selectedId: 'extra',
      votesByPlayer: { p1: 'extra', p2: 'extra', p3: 'extra', p4: 'fast' },
    })
    expect(voter.stats.genieousness).toBe(1)
    expect(begin().modifier).toMatchObject({ id: 'extra', side: 'humans' })
  })
})

describe('Best-of-five sets and succession', () => {
  it.each(['GGG', 'GHGG', 'GHGHG', 'HHH', 'HGHH', 'HGHGH'])(
    'scores %s only after the wishes, spin and vote, retaining the game and perk through the handoff',
    (sequence) => {
      const modifiers = vi.fn(() => perks)
      const nextGame = vi.fn(() => ({}))
      const { s, begin, lockAll, expire, random } = setup(3, {
        opening: game({ modifierOptions: modifiers }),
        following: game({ modifierOptions: modifiers, start: nextGame }),
      })
      const [original, challenger] = s.players
      const scored = vi.fn(),
        ended = vi.fn(),
        changed = vi.fn()
      s.bus.on('set.scored', scored)
      s.bus.on('set.ended', ended)
      s.bus.on('genie.changed', changed)
      const genie = [original.id],
        humans = ['p1', 'p2']
      let genieWins = 0,
        humanWins = 0
      for (const [i, result] of [...sequence].entries()) {
        const side = result === 'G' ? 'genie' : 'humans'
        const other = result === 'G' ? 'humans' : 'genie'
        const winners = result === 'G' ? genie : humans
        const losers = result === 'G' ? humans : genie
        const r = begin()
        expect(r.roundNumber).toBe(i + 1)
        expect(r.genieId).toBe(original.id)
        r.finish(side)
        expect([...s.prompts.keys()]).toEqual(winners)
        for (const prompt of s.prompts.values()) {
          expect(prompt.picks).toBe(1)
          expect(prompt.items).toHaveLength(result === 'G' ? 5 : 3)
        }
        lockAll()
        expect(s.view().phase).toBe('reveal')
        // Only the deciding spin selects the other game. A fresh spin at
        // handoff would return to the opener.
        if (i === sequence.length - 1) random.mockReturnValue(0.75)
        expire()
        expect(s.view().phase).toBe('spin')
        random.mockReturnValue(0)
        expire()
        expect(modifiers).toHaveBeenLastCalledWith(other)
        expect([...s.prompts.keys()]).toEqual(losers)
        expect([s.view().genieWins, s.view().humanWins]).toEqual([genieWins, humanWins])
        expect(ended).not.toHaveBeenCalled()
        lockAll()
        if (result === 'G') genieWins++
        else humanWins++
        expect(scored).toHaveBeenCalledTimes(i + 1)
        expect(scored).toHaveBeenLastCalledWith({ genieWins, humanWins })
        if (i === 1) challenger.stats.genieousness = 10
      }
      expect(s.view().phase).toBe('relic')
      const genieWon = genieWins === 3
      expect(ended).toHaveBeenCalledExactlyOnceWith({
        genieWins,
        humanWins,
        losers: genieWon ? humans : genie,
      })
      expect(modifiers).toHaveBeenCalledTimes(sequence.length)
      expect([...s.prompts.keys()]).toEqual(genieWon ? genie : humans)
      expect(s.view().genie).toBe(original.id)
      const iq = s.players.map((p) => p.stats.iq)
      lockAll()
      expect(s.view().phase).toBe('handoff')
      expect(changed).toHaveBeenCalledExactlyOnceWith({ previousId: original.id, nextId: challenger.id })
      expect(s.players.map((p) => p.stats.iq)).toEqual(iq)
      for (const p of s.players) {
        expect(p.wishIds).toHaveLength(p === original ? genieWins : humanWins)
        expect(p.relicIds).toHaveLength((p === original) === genieWon ? 1 : 0)
      }
      expire()
      expect([s.view().set, s.view().genieWins, s.view().humanWins]).toEqual([2, 0, 0])
      expect(s.view().game).toBe('following')
      expect(nextGame).not.toHaveBeenCalled()
      const next = begin()
      expect(nextGame).toHaveBeenCalledExactlyOnceWith(next)
      expect(next.roundNumber).toBe(sequence.length + 1)
      expect(next.genieId).toBe(challenger.id)
      expect(next.modifier).toMatchObject({ id: 'extra', side: genieWon ? 'humans' : 'genie' })
    },
  )

  it('lets a final minority vote appoint a human with a head and frees their IQ at zero', () => {
    const { s, finish, lockAll, expire, begin, pick } = setup(4, {
      test: game({ modifierOptions: () => perks }),
    })
    const [original, , , next] = s.players
    next.hasOrangeHead = true
    s.wishes.grant(next, 'iVotedForTheOtherOne')
    s.wishes.grant(original, 'severancePay')
    for (let n = 0; n < 2; n++) {
      finish('genie')
      lockAll()
    }
    finish('genie')
    expect(next.stats.genieousness).toBe(0)
    pick('p1', [0])
    pick('p2', [0])
    pick(next.id, [1])
    expect(next.stats.genieousness).toBe(1)
    const gold = original.stats.gold
    expect(s.view().genie).toBe(original.id)
    expire()
    expect(s.view().genie).toBe(next.id)
    expect(original.stats.gold).toBe(gold + 100)
    expect(next.hasOrangeHead).toBe(false)
    expect(next.stats.iq).toBe(0)
    expect(original.relicIds).toHaveLength(1)
    expire()
    begin().finish('genie')
    const offer = s.prompts.get(next.id)!
    expect(offer.picks).toBe(1)
    expect(offer.items.every((c) => c.wingdings && c.rarity !== 'head')).toBe(true)
    next.stats.iq++
    expect(next.stats.iq).toBe(1)
  })

  it('offers 3, 3, 2, 1 or 0 distinct unowned relics as the collection fills', () => {
    const { s } = setup()
    const player = s.players[0]
    const pool = ['A', 'B', 'C', 'D'].map((id) => ({ id, name: id, text: id }))
    for (let n = 0; n <= 4; n++) {
      player.relicIds = pool.slice(0, n).map((r) => r.id)
      const choices = relicOffer(player, pool, 3, () => 0.6)
      expect(choices).toHaveLength(Math.min(3, 4 - n))
      expect(new Set(choices.map((r) => r.id)).size).toBe(choices.length)
      expect(choices.every((r) => !player.relicIds.includes(r.id))).toBe(true)
    }
  })

  it('skips completed collections while other winners may take the same relic and rechecks late ownership', () => {
    const { s, finish, pick, expire } = setup(5)
    const [, done, a, b, c] = s.players
    const [first, second] = s.bonus.relics
    for (const relic of [first, second]) s.bonus.acquire(done, relic.id)
    s.bonus.acquire(a, second.id)
    for (let i = 0; i < 3; i++) finish('humans')
    expect([...s.prompts.keys()]).toEqual([a.id, b.id, c.id])
    expect(s.prompts.get(a.id)!.items).toHaveLength(1)
    expect(s.prompts.get(b.id)!.items).toHaveLength(2)
    pick(a.id, [0])
    pick(b.id, [0])
    s.bonus.acquire(c, first.id)
    expire()
    expect(s.view().phase).toBe('handoff')
    for (const player of [a, b, c]) expect(player.relicIds.filter((id) => id === first.id)).toHaveLength(1)
  })

  it('skips an empty relic phase and emits no role change when the Genie keeps the crown', () => {
    const { s, finish } = setup(2)
    const changed = vi.fn()
    s.bus.on('genie.changed', changed)
    const original = s.leader
    original.stats.genieousness = 10
    for (const relic of s.bonus.relics) s.bonus.acquire(original, relic.id)
    for (let i = 0; i < 3; i++) finish('genie')
    expect(s.view().phase).toBe('handoff')
    expect(s.prompts.size).toBe(0)
    expect(s.view().genie).toBe(original.id)
    expect(changed).not.toHaveBeenCalled()
  })
})

describe('Immediate victory and rematch', () => {
  it('checks the roster after a minigame grants a head in its accepted result', () => {
    const { s, begin } = setup(2)
    const r = begin()
    r.finish('humans', () => {
      s.players[1].hasOrangeHead = true
    })
    expect(s.view().phase).toBe('victory')
    expect(s.prompts.size).toBe(0)
  })

  it.each(['spin', 'playing', 'wish', 'vote', 'relic'])('cancels an active %s on the last head', (phase) => {
    const stop = vi.fn()
    const { s, begin, finish, lockAll, state } = setup(2, {
      test: game({
        modifierOptions: () => perks,
        start: () => ({ stop }),
      }),
    })
    if (phase === 'playing') begin()
    if (phase === 'wish') begin().finish('genie')
    if (phase === 'vote') finish('genie')
    if (phase === 'relic') {
      for (let i = 0; i < 3; i++) {
        finish('genie')
        lockAll()
      }
    }
    expect(s.view().phase).toBe(phase)
    const before = s.view().genieWins
    s.players[1].hasOrangeHead = true
    s.tick()
    expect(state('p0').phase).toBe('victory')
    expect(s.view().genieWins).toBe(before)
    expect(s.prompts.size).toBe(0)
    expect(s.leader.relicIds).toHaveLength(0)
    if (phase === 'playing') expect(stop).toHaveBeenCalledOnce()
  })

  it.each([1, 7])(
    'ends play when the final one of %i humans takes a head, even with other effects pending',
    (humans) => {
      const { s, begin, state, lockAll, advance, send } = setup(humans + 1)
      const [genie, last, ...headed] = s.players
      for (const p of headed) p.hasOrangeHead = true
      s.wishes.grant(genie, 'freshlySqueezed')
      const result = vi.fn(),
        picked = vi.fn()
      s.bus.on('set.scored', result)
      s.bus.on('wish.chosen', picked)
      const r = begin()
      r.finish('humans', () => {
        last.stats.iq = 0
      })
      const prompt = state(last.id).prompt!
      expect(prompt.picks).toBe(1)
      expect(prompt.items.every((c) => c.rarity === 'head')).toBe(true)
      expect(s.view().phase).toBe('wish')
      lockAll()
      expect(s.view().phase).toBe('victory')
      expect(s.leader).toBe(genie)
      expect(s.players.slice(1).every((p) => p.hasOrangeHead)).toBe(true)
      expect(s.prompts.size).toBe(0)
      expect(s.view().until).toBe(0)
      expect(genie.stats.gold).toBe(100)
      expect(picked).not.toHaveBeenCalled()
      for (const p of s.players) expect(state(p.id)).toMatchObject({ phase: 'victory', genie: genie.id })
      send.mockClear()
      advance(120000)
      r.finish('genie', result)
      s.input(last.id, { type: 'choice', id: prompt.id, slots: [0], confirm: true })
      expect(send).not.toHaveBeenCalled()
      expect(result).not.toHaveBeenCalled()
      s.dispose()
      const replay = setup(humans + 1).s
      expect(replay.view().roundId).not.toBe(s.view().roundId)
      expect(replay.bus).not.toBe(s.bus)
      for (const p of replay.players)
        expect(p).toMatchObject({
          stats: defaults.startingStats,
          hasOrangeHead: false,
          wishIds: [],
          relicIds: [],
        })
    },
  )
})

it('does not remount controllers or restart an active round on repeated start', () => {
  const { s, begin, rounds, advance, send } = setup(2)
  const round = begin()
  send.mockClear()
  advance(100, false)
  s.start()
  expect(rounds).toHaveLength(1)
  expect(round.now()).toBe(100)
  expect(send).not.toHaveBeenCalled()
  round.finish('humans')
  expect(s.view().phase).toBe('wish')
  s.dispose()
})
