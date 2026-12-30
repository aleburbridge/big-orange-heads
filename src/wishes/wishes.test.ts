import { describe, expect, it, vi } from 'vitest'
import defaults from '../../spec/big-orange-heads-options.json'
import {
  chooseGenie,
  createBus,
  createCatalog,
  createPlayer,
  createWishes,
  validateWishes,
  wingdingsChance,
} from '.'
import { createDeck } from './deck'
import type { PickEvent } from './catalog'

function roster(count: number) {
  return Array.from({ length: count }, (_, i) => createPlayer(String(i), 'Seat ' + i, defaults.startingStats))
}

function setup(count = 3, rng = () => 0, options = defaults) {
  const players = roster(count)
  const bus = createBus()
  const wishes = createWishes(options, players, bus, rng)
  return { players, bus, ...wishes }
}

describe('player records and Genie succession', () => {
  it('keeps live, serializable stats isolated and clamps direct writes', () => {
    const [a, b] = roster(2)
    a.stats.gold -= 200
    a.stats.iq -= 110
    a.stats.love -= 4
    expect(a.stats).toMatchObject({ gold: 0, iq: 0, love: -4 })
    a.stats.iq += 115
    expect(a.stats.iq).toBe(115)
    a.hasOrangeHead = true
    a.stats.iq += 1
    expect(JSON.parse(JSON.stringify(a))).toMatchObject({ hasOrangeHead: true, stats: { iq: 0 } })
    a.hasOrangeHead = false
    expect(a.stats.iq).toBe(0)
    a.stats.iq += 1
    expect(a.stats.iq).toBe(1)
    expect(b.stats).toEqual(defaults.startingStats)
  })

  it('filters the remaining leaders at each step, draws once only for a full tie', () => {
    const players = roster(6)
    const rng = vi.fn(() => 0.5)
    const [a, b, c, d, e, f] = players
    a.stats.iq = 1000
    a.stats.genieousness = -1
    b.stats.iq = 90
    b.stats.strength = 100
    c.stats.strength = 0
    c.stats.piousness = 100
    d.stats.piousness = -5
    expect(chooseGenie(players, () => 0.49999)).toBe(e.id)
    expect(chooseGenie(players, rng)).toBe(f.id)
    f.stats.piousness++
    expect(chooseGenie(players, rng)).toBe(f.id)
    e.stats.strength++
    expect(chooseGenie(players, rng)).toBe(e.id)
    c.stats.iq++
    expect(chooseGenie(players, rng)).toBe(c.id)
    b.hasOrangeHead = true
    b.stats.genieousness++
    expect(chooseGenie(players, rng)).toBe(b.id)
    expect(b.hasOrangeHead).toBe(true)
    expect(rng).toHaveBeenCalledOnce()
  })
})

describe('free-text events', () => {
  it('matches exactly, delivers in registration order and defers nested events FIFO', () => {
    const { on, emit } = createBus()
    const log: string[] = []
    const off = on('A', () => {
      log.push('a')
      emit('B')
      emit('C')
    })
    on('A', () => log.push('a2'))
    on('B', () => {
      log.push('b')
      emit('D')
    })
    on('D', () => log.push('d'))
    on('C', () => log.push('c'))
    emit('a')
    emit('A')
    off()
    off()
    emit('A')
    expect(log).toEqual(['a', 'a2', 'b', 'c', 'd', 'a2'])
  })

  it('diagnoses a development event loop and clears the queue on failure', () => {
    const { on, emit } = createBus()
    const off = on('again', function recur() {
      emit('again')
    })
    expect(() => emit('again')).toThrow(/again\/recur/)
    off()
    expect(() => emit('again')).not.toThrow()
  })
})

describe('physical deck and independent catalog draws', () => {
  const catalog = createCatalog(defaults.wishes)
  const build = (humans: number, rng = () => 0) => createDeck(defaults.deck, catalog, humans, rng)

  it.each([1, 2, 3, 4, 5, 6, 7])('deals complete simultaneous hands for %i humans', (humans) => {
    const deck = build(humans)
    const count = Math.max(16, 3 * humans)
    expect(deck.draw).toHaveLength(count)
    const common = deck.draw.filter((copy) =>
      catalog.some((card) => card.id === copy.wishId && card.rarity === 'common'),
    )
    expect(common).toHaveLength(count - 4)
    expect(new Set(common.map((copy) => copy.wishId))).toHaveLength(8)
    const hands = Array.from({ length: humans }, deck.deal)
    expect(new Set(hands.flat().map((copy) => copy.copyId))).toHaveLength(3 * humans)
    hands.forEach(deck.release)
    expect(deck.discard).toHaveLength(3 * humans)
  })

  it('reshuffles only released hands even in a partially depleted deal', () => {
    const deck = build(7)
    const first = deck.deal()
    deck.release(first)
    deck.release(first)
    const hands = Array.from({ length: 7 }, deck.deal)
    expect(hands.at(-1)).toEqual(expect.arrayContaining(first))
    expect(new Set(hands.flat().map((c) => c.copyId))).toHaveLength(21)
    expect(() => deck.deal()).toThrow()
    expect(deck.discard).toHaveLength(0)

    const smaller = build(5)
    const closed = Array.from({ length: 5 }, smaller.deal)
    closed.forEach(smaller.release)
    const next = Array.from({ length: 5 }, smaller.deal)
    expect(new Set(next.flat().map((c) => c.copyId))).toHaveLength(15)
    expect(smaller.discard).toHaveLength(0)
    expect(smaller.draw).toHaveLength(1)
  })

  it('removes exhausted rarity tiers and inserts only new physical copies at either end', () => {
    let value = 0
    const deck = build(7, () => value)
    const before = [...deck.draw]
    expect(before.some((c) => c.wishId === 'fluentInWingdings')).toBe(false)
    value = 0.99999
    const designs = deck.genieOptions()
    expect(new Set(designs)).toHaveLength(5)
    expect(designs.slice(0, 3)).toEqual(['myNakama', 'fluentInWingdings', 'employeeOfTheMonth'])
    expect(deck.draw).toEqual(before)
    deck.insert(designs[2])
    expect(deck.draw.at(-1)?.wishId).toBe(designs[2])
    value = 0
    deck.insert(designs[3])
    expect(deck.draw[0].wishId).toBe(designs[3])
    expect(deck.draw.slice(1, -1)).toEqual(before)

    const empty = build(7)
    const hands = Array.from({ length: 7 }, empty.deal)
    empty.release(hands[0])
    empty.insert('suddenWealth')
    expect(empty.draw).toEqual([{ copyId: 22, wishId: 'suddenWealth' }])
    expect(empty.discard).toHaveLength(3)
  })

  it('uses relative weights, then selects within tier', () => {
    let value = 0
    const deck = build(1, () => value)
    for (const [roll, tier] of [
      [0.5999, 'common'],
      [0.6, 'uncommon'],
      [0.87, 'rare'],
      [0.97, 'legendary'],
    ] as const) {
      value = roll
      expect(catalog.find((c) => c.id === deck.genieOptions()[0])?.rarity).toBe(tier)
    }
  })
})

describe('readability and selection', () => {
  const curve = defaults.iq.wingdingsPercentByIQ
  it.each([
    [100, 0.049, true],
    [100, 0.05, false],
    [1, 0.949, true],
    [1, 0.95, false],
    [25, 0.649, true],
    [25, 0.65, false],
    [115, 0.05, false],
  ])('IQ %i at roll %f', (iq, roll, result) => {
    const {
      players: [a, b],
      offer,
    } = setup(2, () => roll)
    a.stats.iq = b.stats.iq = iq
    a.stats.luck = 100
    expect(offer(a, 'genie').cards.every((card) => card.wingdings === result)).toBe(true)
    expect(offer(b, 'humans').cards.every((card) => card.wingdings === result)).toBe(true)
  })

  it('interpolates numerically with clamped endpoints', () => {
    expect(wingdingsChance(curve, -1)).toBe(1)
    expect(wingdingsChance(curve, 37.5)).toBe(0.5)
    expect(wingdingsChance(curve, 87.5)).toBe(0.1)
    expect(wingdingsChance(curve, 500)).toBe(0.05)
  })

  it('keeps independent slot rolls on reconnect, awards the saved flag once, and checks offer identity', () => {
    const rng = vi.fn(() => 0.99)
    const {
      players: [a],
      grant,
      offer,
      resolve,
    } = setup(2, rng)
    grant(a, 'fluentInWingdings')
    rng.mockReturnValueOnce(0.99).mockReturnValueOnce(0.04).mockReturnValueOnce(0.05)
    const first = offer(a, 'humans')
    expect(first.cards.map((c) => c.wingdings)).toEqual([false, true, false])
    a.stats.iq = 0
    expect(offer(a, 'humans')).toBe(first)
    expect(resolve({ ...first }, [1], () => false)).toBe(false)
    for (const slots of [[-1], [3], [0.5], [NaN], [], [0, 1]])
      expect(resolve(first, slots, () => false)).toBe(false)
    expect(resolve(first, [1], () => false)).toBe(true)
    expect(resolve(first, [1], () => false)).toBe(false)
    expect(a.stats.genieousness).toBe(1)
    expect(a.wishIds).toHaveLength(2)
  })

  it('replaces the entire card, preserves existing wishes and gives two future picks only', () => {
    const {
      players: [a, b],
      grant,
      offer,
      resolve,
      bus,
    } = setup(3, () => 0.99999)
    grant(a, 'leftmostWish')
    grant(a, 'fluentInWingdings')
    grant(b, 'freshlySqueezed')
    a.stats.iq = 0
    const check = vi.fn(() => false)
    const first = offer(a, 'humans')
    expect(first.picks).toBe(1)
    for (const card of first.cards)
      expect(card).toMatchObject({ name: 'BIG ORANGE HEAD!!!', wingdings: false })
    a.stats.iq += 5
    const gain = vi.fn()
    bus.on('iq.gained', gain)
    expect(resolve(first, [0], check)).toBe(true)
    expect(check).toHaveBeenCalledOnce()
    expect(a.hasOrangeHead).toBe(true)
    expect(a.stats.iq).toBe(0)
    expect(a.stats.genieousness).toBe(0)
    expect(b.stats.gold).toBe(140)
    expect(a.wishIds).toHaveLength(2)

    const second = offer(a, 'humans')
    expect(second.picks).toBe(2)
    expect(second.cards.every((card) => card.wingdings && card.rarity !== 'head')).toBe(true)
    expect(resolve(second, [0, 0], check)).toBe(false)
    const order: number[] = []
    bus.on<PickEvent>('wish.chosen', (pick) => order.push(pick.slot))
    expect(resolve(second, [2, 0], check)).toBe(true)
    expect(order).toEqual([0, 2])
    expect(a.wishIds).toHaveLength(4)
    expect(a.stats.genieousness).toBeGreaterThanOrEqual(2)
    expect(gain).not.toHaveBeenCalled()
    a.hasOrangeHead = false
    const genie = offer(a, 'genie')
    expect(genie.picks).toBe(1)
    expect(genie.cards.every((card) => card.wingdings && card.rarity !== 'head')).toBe(true)
    resolve(genie, [0], check)
    expect(a.stats.iq).toBe(2)
    expect(gain).toHaveBeenCalledWith({ playerId: a.id, gain: 2 })
    expect(check).toHaveBeenCalledOnce()
  })

  it('short-circuits all other rewards and pending resolutions at immediate victory', () => {
    const {
      players: [a, b, c],
      grant,
      offer,
      resolve,
    } = setup()
    a.stats.iq = 0
    b.hasOrangeHead = true
    grant(c, 'freshlySqueezed')
    const first = offer(a, 'humans')
    const other = offer(b, 'humans')
    expect(resolve(first, [1], () => a.hasOrangeHead && b.hasOrangeHead)).toBe(true)
    expect(resolve(other, [0, 2], () => false)).toBe(false)
    expect(b.wishIds).toEqual([])
    expect(c.stats.gold).toBe(100)
    expect(c.wishIds).toEqual([])
  })
})

describe('persistent copies and counters', () => {
  it('resolves the full preceding listener chain before adding the picked copy', () => {
    const {
      players: [a],
      offer,
      resolve,
      bus,
    } = setup()
    const before: number[] = []
    bus.on('iq.gained', () => bus.emit('reward.followup'))
    bus.on('reward.followup', () => before.push(a.wishIds.length))
    for (const iq of [100, 102, 106]) {
      const value = offer(a, 'genie')
      expect(value.cards[0].id).toBe('leftmostWish')
      resolve(value, [0], () => false)
      expect(a.stats.iq).toBe(iq)
    }
    expect(before).toEqual([1, 2])
  })

  it('allows distinct physical copies of the same design and never rewards a retry', () => {
    const options = structuredClone(defaults)
    options.deck.humanOfferSize = 16
    const {
      players: [a],
      offer,
      resolve,
    } = setup(2, () => 0, options)
    a.hasOrangeHead = true
    const hand = offer(a, 'humans')
    const id = 'iVotedForTheOtherOne'
    const slots = hand.cards.flatMap((card, i) => (card.id === id ? [i] : [])).slice(0, 2)
    expect(slots).toHaveLength(2)
    expect(resolve(hand, slots, () => false)).toBe(true)
    expect(resolve(hand, [...slots].reverse(), () => false)).toBe(false)
    expect(a.wishIds).toEqual([id, id])
  })

  it('uses displayed positions for the middle pick with three or five cards and recognizes shared designs', () => {
    const {
      players: [a, b],
      grant,
      bus,
    } = setup()
    grant(a, 'middleManagement')
    grant(a, 'middleManagement')
    grant(a, 'illHaveWhatTheyreHaving')
    const pick = (playerId: string, slot: number, optionCount: number, wishId = 'middleManagement') =>
      bus.emit('wish.chosen', { playerId, wishId, slot, optionCount, wingdings: false })
    pick(a.id, 1, 5)
    pick(a.id, 2, 5)
    pick(a.id, 1, 3)
    pick(b.id, 1, 3)
    pick(b.id, 2, 5, 'leftmostWish')
    expect(a.stats.gold).toBe(200)
    expect(a.stats.respect).toBe(2)
  })

  it('tracks wins and cumulative losses across minigames, sets and both role changes', () => {
    const {
      players: [a, b],
      grant,
      bus,
    } = setup()
    for (const wish of ['theComebackKid', 'theComebackKid', 'thoughtsAndPrayers', 'severancePay'])
      grant(a, wish)
    const result = (game: string, win: boolean) =>
      bus.emit('round.ended', {
        game,
        winners: [win ? a.id : b.id],
        losers: [win ? b.id : a.id],
      })
    result('chess', false)
    bus.emit('genie.changed', { previousId: a.id, nextId: b.id })
    result('horse', true)
    result('throw', true)
    result('spill', false)
    result('pachinko', false)
    bus.emit('genie.changed', { previousId: b.id, nextId: a.id })
    result('punch', true)
    expect(a.stats).toMatchObject({ strength: 9, piousness: 100, gold: 200, luck: 3 })
    expect(b.stats).toEqual(defaults.startingStats)
  })

  it('ignores non-voters, winning votes, non-sweeps and winning teams', () => {
    const {
      players: [a, b],
      grant,
      bus,
    } = setup()
    grant(a, 'iVotedForTheOtherOne')
    grant(a, 'sweptUnderTheRug')
    grant(a, 'suddenWealth')
    for (const votesByPlayer of [{ [b.id]: 'x' }, { [a.id]: 'y' }, { [a.id]: 'x' }]) {
      bus.emit('modifier.drawn', { selectedId: 'y', votesByPlayer })
    }
    bus.emit('set.scored', { genieWins: 1, humanWins: 1 })
    bus.emit('set.scored', { genieWins: 2, humanWins: 2 })
    bus.emit('set.ended', { genieWins: 2, humanWins: 3, losers: [a.id] })
    bus.emit('set.ended', { genieWins: 3, humanWins: 0, losers: [b.id] })
    bus.emit('set.ended', { genieWins: 0, humanWins: 3, losers: [a.id] })
    expect(a.stats).toMatchObject({ genieousness: 1, luck: 6, gold: 175 })
  })

  it('pays once for all copies after adding a second at two tasks and removes every listener on rematch', () => {
    const {
      players: [a, b],
      grant,
      bus,
      dispose,
      offer,
      resolve,
    } = setup()
    const complete = (playerId = a.id) => bus.emit('relic.completed', { playerId, relicId: 'rockTheBaby' })
    const payout = vi.fn()
    bus.on('genieousness.gained', payout)
    grant(a, 'employeeOfTheMonth')
    complete()
    complete(b.id)
    complete()
    grant(a, 'employeeOfTheMonth')
    expect(a.stats.genieousness).toBe(0)
    complete()
    expect(a.stats.genieousness).toBe(2)
    expect(payout).toHaveBeenCalledExactlyOnceWith({ playerId: a.id, gain: 2 })
    complete()
    complete()
    complete()
    expect(a.stats.genieousness).toBe(4)
    const pending = offer(a, 'genie')
    dispose()
    expect(a.wishIds).toEqual([])
    expect(resolve(pending, [0], () => false)).toBe(false)
    // A newly granted copy must not restart a disposed listener on the old bus.
    const next = createWishes(defaults, [a, b], createBus(), () => 0)
    next.grant(a, 'employeeOfTheMonth')
    dispose()
    expect(a.wishIds).toEqual(['employeeOfTheMonth'])
    complete()
    complete()
    complete()
    expect(a.stats.genieousness).toBe(4)
  })

  it('uses the game settings for displayed rewards, triggers and thresholds', () => {
    const options = structuredClone(defaults)
    options.wishes.leftmostWish.iq = 15
    options.wishes.employeeOfTheMonth.tasksRequired = 1
    options.wishes.employeeOfTheMonth.genieousness = 4
    const {
      players: [a],
      grant,
      describe,
      bus,
    } = setup(2, () => 0, options)
    grant(a, 'employeeOfTheMonth')
    grant(a, 'leftmostWish')
    expect(describe('leftmostWish').text).toContain('15 IQ')
    bus.emit('relic.completed', { playerId: a.id })
    bus.emit('wish.chosen', { playerId: a.id, slot: 0 })
    expect(a.stats).toMatchObject({ iq: 115, genieousness: 4 })
  })
})

describe('settings errors identify the failing field', () => {
  it.each([
    ['startingStats.gold', -1],
    ['iq.wingdingsPercentByIQ.0', 99],
    ['iq.wingdingsPercentByIQ.1', 110],
    ['deck.humanOfferSize', 1],
    ['deck.genieOfferSize', 14],
    ['deck.rarityWeights.legendary', -1],
    ['deck.randomAdditions', 1.5],
    ['deck.startingCommonCopies', 7],
    ['wishes.leftmostWish.iq', '2'],
    ['wishes.freshlySqueezed.rarity', 'extra'],
    ['wishes.thoughtsAndPrayers.lossesRequired', 0],
    ['wishes.employeeOfTheMonth.tasksRequired', -2],
    ['wishes.myNakama.strength', 0],
    ['wishes.myNakama.strengthPerIqLoss', 1.5],
  ] as const)('%s', (key, value) => {
    const options = structuredClone(defaults)
    const path = key.split('.')
    const field = path.pop()!
    const record = path.reduce((object, k) => Reflect.get(object, k), options as object)
    Reflect.set(record, field, value)
    expect(() => validateWishes(options)).toThrow(key)
  })
})
