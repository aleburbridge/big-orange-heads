import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { TestSession } from './testSession'
import { games } from '../src/catalog'
import { midgame } from '../src/demo/midgame'
import { showdownScenario } from '../src/demo/scenario'
import { DemoTable } from '../src/demo/table'
import type { Snapshot } from '../src/messages'
import { Session, type Runtime } from '../src/session'
import { Progression } from '../src/progression'
import type { GameState } from '../src/gameState'
import type { BonusView } from '../src/extras/host'

const screen = { replaceChildren() {} } as unknown as HTMLElement

const invalid: [string, (state: GameState) => void][] = [
  ['disabled minigame', (s) => (s.game = 'phoneThrow')],
  ['progress meters', (s) => (s.humanity = -1)],
  ['progress meters', (s) => (s.genieousness = 0.5)],
  [
    'showdown threshold',
    (s) => {
      s.phase = 'showdownReady'
      s.winner = 'humans'
      s.humanWins = 2
    },
  ],
  ['modifier outside rematch', (s) => (s.modifier = { id: 'gallop', side: 'humans' })],
  [
    'winner missing from score',
    (s) => {
      s.humanWins = 1
      s.winner = 'genie'
      s.modifier = { id: 'gallop', side: 'humans' }
    },
  ],
  [
    'winner missing from score',
    (s) => {
      Object.assign(s, { phase: 'vote', until: 30000, genieWins: 1, winner: 'humans' })
    },
  ],
  [
    'modifier must help the losing side',
    (s) => {
      s.humanWins = 1
      s.winner = 'humans'
      s.modifier = { id: 'gallop', side: 'humans' }
    },
  ],
  [
    'wager',
    (s) =>
      s.bonuses.wagers.push({ owner: s.genie, target: s.genie, event: 'genie', amount: 10, multiplier: 3 }),
  ],
  ['completed set score', (s) => (s.genieWins = 2)],
  ['round and set score', (s) => (s.humanWins = s.genieWins = 3)],
  ['victory condition', (s) => (s.phase = 'victory')],
  [
    'handoff',
    (s) =>
      Object.assign(s, {
        phase: 'handoff',
        previousGenie: 'absent',
        humanWins: 2,
        winner: 'humans',
        until: 3000,
      }),
  ],
  [
    'wish reveal',
    (s) =>
      Object.assign(s, {
        phase: 'reveal',
        winner: 'genie',
        until: 3000,
        reveal: [{ name: 'wrong player', cards: ['Leftmost Wish'] }],
      }),
  ],
  [
    'victory condition',
    (s) => {
      for (const p of s.players)
        if (p.id !== s.genie) {
          p.hasOrangeHead = true
          p.stats.iq = 0
        }
    },
  ],
  [
    'unfinished set score',
    (s) => {
      s.phase = 'handoff'
      s.winner = 'humans'
      s.genieousness = 0
      Object.assign(s, { previousGenie: s.players[0].id })
      s.until = 3000
    },
  ],
  ['disconnected seats', (s) => s.disconnected.push('gone')],
  ['ready seats', (s) => s.ready.push('gone')],
  ['phase deadline', (s) => (s.until = -1)],
  ['IQ or gold', (s) => (s.players[0].hasOrangeHead = true)],
  ['all seats already ready', (s) => (s.ready = s.players.map((p) => p.id))],
  ['wish activation', (s) => s.wishes.activations.pop()],
  ['wish deck copies', (s) => (s.wishes.deck.draw[0] = s.wishes.deck.draw[1])],
  ['notice owner', (s) => s.bonuses.notices.push(['unknown', { text: 'Win', until: 2000 }])],
  [
    'wager',
    (s) =>
      s.bonuses.wagers.push({ owner: 'gone', amount: 10, event: 'loss', target: s.genie, multiplier: 2 }),
  ],
]
it.each(invalid)('rejects inconsistent %s before startup (case %#)', (problem, corrupt) => {
  const saved = midgame(defaults)
  corrupt(saved)
  const send = vi.fn()
  expect(() => new Session(saved, { screen, games, send, changed() {} })).toThrow(problem)
  expect(send).not.toHaveBeenCalled()
})

it.each(['genie', undefined] as const)(
  'uses the game label for a rematch with previous winner %s',
  (winner) => {
    const saved = midgame(defaults)
    saved.genieWins = 1
    saved.winner = winner
    const modifier = { id: 'gallop', side: 'humans', label: 'Stale instructions' } as const
    saved.modifier = modifier
    const session = new Session(saved, { games, screen, send() {}, changed() {} })
    expect(session.view().modifier).toEqual({ ...modifier, label: 'Double every sixth step' })
    expect(session.checkpoint().modifier).toEqual({ id: 'gallop', side: 'humans' })
    expect(saved.modifier).toHaveProperty('label', 'Stale instructions')
    session.dispose()
  },
)

it.each(['genie', 'humans'] as const)('allows %s as the last winner of a tied set', (winner) => {
  const saved = midgame(defaults)
  saved.genieWins = saved.humanWins = 1
  saved.winner = winner
  saved.modifier = { id: 'gallop', side: winner === 'genie' ? 'humans' : 'genie' }
  const session = new Session(saved, { games, screen, send() {}, changed() {} })
  expect(session.checkpoint().modifier).toEqual(saved.modifier)
  session.dispose()
})

it('flags only the popup recipient on the scoreboard until the challenge expires', () => {
  const saved = midgame(defaults)
  const owner = saved.players[1].id
  saved.bonuses.serial = 1
  saved.bonuses.popup = { owner, offer: { id: 1, kind: 'confusingColorTap', until: 5000 } }
  let now = 0
  const phones = new Map<string, Snapshot>()
  const game = new Session(saved, {
    games,
    screen,
    changed() {},
    clock: () => now,
    send(id, packet) {
      if (packet.type === 'state') phones.set(id, packet)
    },
  })
  game.start()
  const board = game.view()
  expect(board.popupOwner).toBe(owner)
  expect(JSON.stringify(board)).not.toContain('confusingColorTap')
  for (const [id, phone] of phones) {
    expect(phone).not.toHaveProperty('popupOwner')
    expect(!!(phone.bonus as BonusView | undefined)?.offer).toBe(id === owner)
  }
  game.input(owner, { type: 'bonus', session: board.id, data: { op: 'start', id: 1 } })
  expect(game.view().popupOwner).toBe(owner)
  now = defaults.popups.confusingColorTap.responseSeconds * 1000
  game.tick()
  expect(game.view().popupOwner).toBeUndefined()
  expect((phones.get(owner)!.bonus as BonusView).notice).toBeDefined()
  game.dispose()
})

it('broadcasts accepted bonus progress once and ignores rejected packets', () => {
  const saved = midgame(defaults)
  const [owner, other] = saved.players
  saved.bonuses.serial = 1
  saved.bonuses.popup = { owner: owner.id, offer: { id: 1, kind: 'popAllTheBubbles', until: 5000 } }
  const send = vi.fn()
  const changed = vi.fn()
  const game = new Session(saved, { games, screen, send, changed, clock: () => 0 })
  game.start()
  send.mockClear()
  changed.mockClear()
  const input = (data: unknown, player = owner.id) =>
    game.input(player, { type: 'bonus', session: game.view().id, data })
  const start = { id: 1, op: 'start' }
  const tap = { id: 1, op: 'answer', value: 0 }
  input(null)
  input({ ...start, id: 2 })
  input(start, other.id)
  input(tap)
  expect(send).not.toHaveBeenCalled()
  input(start)
  input(start)
  input({ ...tap, value: 1 })
  expect(changed).toHaveBeenCalledOnce()
  input(tap)
  input(tap)
  expect(changed).toHaveBeenCalledTimes(2)
  expect(send).toHaveBeenCalledTimes(2 * saved.players.length)
  game.dispose()
})

it('rejects a pending showdown offer before startup but preserves accepted bets', () => {
  const saved = showdownScenario(defaults)
  const io = { games, screen, send: vi.fn(), changed() {} }
  saved.bonuses.wagers.push({
    owner: saved.genie,
    target: saved.players[1].id,
    event: 'genie',
    amount: 10,
    multiplier: 2,
  })
  const game = new Session(saved, io)
  expect(game.checkpoint().bonuses.wagers).toEqual(saved.bonuses.wagers)
  game.dispose()
  saved.bonuses.serial = 1
  saved.bonuses.popup = { owner: saved.genie, offer: { id: 1, kind: 'dragon', until: 5000 } }
  expect(() => new Session(saved, io)).toThrow('outstanding popup during showdown')
  expect(io.send).not.toHaveBeenCalled()
})

it('shows only the Ready cue from the current match settings on the shared display', () => {
  const saved = midgame(defaults)
  saved.options.wheel.disabled = []
  saved.game = 'phoneThrow'
  const runtime = { games, screen, send() {}, changed() {} }
  const boosted = new Session(saved, runtime)
  saved.options.minigames.phoneThrow.genieBoostPercentPerHuman = 0
  const plain = new Session(saved, runtime)
  expect(boosted.view().readyCue).toContain('height')
  expect(plain.view().readyCue).toBeUndefined()
  expect(plain.view()).not.toHaveProperty('options')
  boosted.dispose()
  plain.dispose()
})

function dealtWishes(withHead = false) {
  const match = new Progression(midgame(defaults), {
    id: 'test',
    games,
    now: () => 0,
    random: () => 0,
    stopRound() {},
  })
  for (const player of match.players) match.markReady(player.id)
  match.begin()
  match.players[1].stats.iq = 0
  match.players[0].hasOrangeHead = withHead
  match.finish('humans', () => {})
  const offers = match.wishes.offers()
  const saved: GameState = JSON.parse(JSON.stringify(match.checkpoint([])))
  match.dispose()
  return { saved, offers }
}

it('rejects a single head substituted into a dealt hand or a second display copy', () => {
  const { saved, offers } = dealtWishes()
  const runtime = { games, screen, send: vi.fn(), changed() {} }
  const first = saved.wishes.pending[0]
  expect(first).not.toHaveProperty('offer')
  const copy = first.hand![0]
  const original = copy.wishId
  copy.wishId = 'bigOrangeHead'
  expect(() => new Session(saved, runtime)).toThrow(/wish character masks|wish deck copies/)
  copy.wishId = original
  const offer = structuredClone(offers[0])
  offer.cards[0].id = 'bigOrangeHead'
  Object.assign(first, { offer })
  expect(() => new Session(saved, runtime)).toThrow('wish offer')
  expect(runtime.send).not.toHaveBeenCalled()
})

it('requires every offered slot to stay disguised for a player with a head', () => {
  const { saved } = dealtWishes(true)
  const io = { games, screen, send() {}, changed() {} }
  const session = new Session(saved, io)
  const restored = session.checkpoint()
  session.dispose()
  expect(restored.wishes.pending[0].wingdings.every(Boolean)).toBe(true)
  restored.wishes.pending[0].wingdings[1] = false
  expect(() => new Session(restored, io)).toThrow('readable wish for orange head')
})

it('rejects a missing round summary while choosing wishes', () => {
  const { saved } = dealtWishes()
  Reflect.deleteProperty(saved, 'summary')
  expect(() => new Session(saved, { games, screen, send() {}, changed() {} })).toThrow('round summary')
})

it('retains the original hand and whole-hand replacement when IQ changes after dealing', () => {
  const { saved, offers } = dealtWishes()
  saved.players[0].stats.iq = 0
  saved.players[1].stats.iq = 3
  const random = vi.fn(() => 0.99)
  const runtime = { games, screen, random, clock: () => 0, send() {}, changed() {} }
  const session = new TestSession(saved, runtime)
  session.start()
  expect(session.wishes.offers()).toEqual(offers)
  expect(session.checkpoint().wishes).toEqual(saved.wishes)
  expect(random).not.toHaveBeenCalled()
  for (const playerId of [...session.prompts.keys()]) {
    session.input(playerId, {
      type: 'choice',
      id: session.prompts.get(playerId)!.id,
      slots: [0],
      confirm: true,
    })
  }
  // A randomly dealt My Nakama keeps the hand private until its owner chooses a partner.
  if (session.view().phase === 'partner') {
    expect(session.view().reveal).toEqual([])
    for (const [playerId, prompt] of session.prompts) {
      session.input(playerId, { type: 'choice', id: prompt.id, slots: [0], confirm: true })
    }
  }
  expect(session.players[0].hasOrangeHead).toBe(false)
  expect(session.players[0].wishIds.at(-1)).toBe(offers[0].cards[0].id)
  expect(session.players[1].hasOrangeHead).toBe(true)
  expect(session.view().reveal.map((row) => row.cards)).toEqual(offers.map((offer) => [offer.cards[0].name]))
  session.dispose()
  saved.wishes.pending[1].wingdings[0] = true
  expect(() => new Session(saved, runtime)).toThrow('wish replacement')
})

it('rejects a stale Ready message across host reloads and keeps previously delivered packets independent', async () => {
  const state = midgame(defaults)
  const [grant] = state.players
  const packets: Snapshot[] = []
  const runtime: Runtime = {
    games,
    screen,
    changed() {},
    send(id, p) {
      if (id === grant.id && p.type === 'state') packets.push(p)
    },
  }
  async function reload() {
    vi.resetModules()
    const { Session } = await import('../src/session')
    const session = new Session(state, runtime)
    session.start()
    return session
  }
  const first = await reload()
  const original = packets[0]
  const ready = { type: 'ready', roundId: original.roundId }
  first.input(grant.id, ready)
  expect(packets.at(-1)!.ready).toBe(true)
  expect(original.ready).toBe(false)
  expect(original.player).toEqual(grant)
  first.dispose()
  expect(original.player).toEqual(grant)
  const second = await reload()
  second.input(grant.id, ready)
  expect(second.checkpoint().ready).toEqual([])
  expect(second.checkpoint().players[0]).toEqual(grant)
  second.dispose()
})

it('uses the current clock when switching to a seat with a private offer', () => {
  const state = midgame(defaults)
  state.options.popups.chancePerPlayerPercent = 0
  const target = state.players[1].id
  state.players[1].stats.gold = defaults.balance.dragonPriceGold
  vi.useFakeTimers()
  try {
    const table = new DemoTable(screen, state, () => {})
    const snapshots: Snapshot[] = []
    const link = table.connect((p) => {
      if (p.type === 'state') snapshots.push(p)
    })
    try {
      vi.advanceTimersByTime(5500)
      table.select(target)
      const view = snapshots.at(-1)!
      const offer = (view.bonus as BonusView).offer!
      expect(offer.kind).toBe('dragon')
      expect(offer.until - view.now).toBe(
        defaults.popups.offerSeconds * 1000 - (5500 - 50), // first host tick at 50 ms
      )
    } finally {
      link.close()
    }
  } finally {
    vi.useRealTimers()
  }
})

it('detaches module checkpoints and shared views from later mutations and disposal', () => {
  const state = midgame(defaults)
  let wall = 0
  state.players[0].stats.gold = defaults.balance.dragonPriceGold
  const session = new TestSession(state, { games, screen, clock: () => wall, changed() {}, send() {} })
  session.start()
  wall = 1000
  session.tick()
  const oldView = session.view()
  const wishes = session.wishes.checkpoint()
  const first = structuredClone(wishes)
  const popup = session.bonus.checkpoint().popup!
  const grant = session.players[0]
  expect(oldView).not.toHaveProperty('prompts')
  expect(oldView.players[0]).not.toHaveProperty('wishIds')
  expect(popup.offer.kind).toBe('dragon')
  const snapshot = session.bonus.checkpoint()
  popup.offer.until = 0
  expect(session.bonus.checkpoint()).toEqual(snapshot)
  session.bus.emit('round.ended', { winners: [], losers: [grant.id] })
  grant.stats.gold = 0
  session.dispose()
  expect(wishes).toEqual(first)
  expect(oldView.players[0].stats.gold).toEqual(state.players[0].stats.gold)
})

it('waits for start, initializes once and ignores work outside the running lifecycle', () => {
  let wall = 0
  const send = vi.fn(),
    changed = vi.fn()
  const state = midgame(defaults)
  const s = new Session(state, { games, screen, send, changed, clock: () => wall })
  const ready = { type: 'ready', roundId: s.view().roundId }
  wall += 60000
  s.connections(new Set())
  s.tick()
  s.input(state.players[0].id, ready)
  expect(s.view().now()).toBe(state.elapsed)
  expect(s.view().ready.size).toBe(0)
  expect(s.view().waiting).toEqual([])
  expect(send).not.toHaveBeenCalled()
  s.start()
  wall += 350
  s.start()
  expect(s.view().now()).toBe(state.elapsed + 350)
  expect(changed).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledTimes(2 * state.players.length)
  s.dispose()
  s.start()
  s.tick()
  s.connections(new Set())
  s.input(state.players[0].id, ready)
  expect(changed).toHaveBeenCalledOnce()
  expect(() => s.checkpoint()).toThrow(/disposed/)
})
