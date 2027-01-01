import { describe, expect, it, vi } from 'vitest'
import defaults from '../../spec/big-orange-heads-options.json'
import {
  displayWish,
  createBus,
  createCatalog,
  createPlayer,
  createWishEngine,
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
  const wishes = createWishEngine(options, players, bus, rng)
  return { players, bus, ...wishes }
}

describe('player records', () => {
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
    expect(new Set(common.map((copy) => copy.wishId))).toHaveLength(7)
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
    expect(designs.slice(0, 3)).toEqual(['myNakama', 'fluentInWingdings', 'iVotedForTheOtherOne'])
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
    empty.insert('leftmostWish')
    expect(empty.draw).toEqual([{ copyId: 22, wishId: 'leftmostWish' }])
    expect(empty.discard).toHaveLength(3)
  })

  it('uses relative weights, then selects within tier', () => {
    let value = 0
    const deck = build(1, () => value)
    for (const [roll, tier] of [
      // The empty rare tier contributes no weight.
      [0.66, 'common'],
      [0.67, 'uncommon'],
      [0.96, 'uncommon'],
      [0.97, 'legendary'],
    ] as const) {
      value = roll
      expect(catalog.find((c) => c.id === deck.genieOptions()[0])?.rarity).toBe(tier)
    }
  })
})

describe('readability and selection', () => {
  const curve = defaults.iq
  it.each([
    [100, 0, false],
    [100, 0.05, false],
    [71, 0, false],
    [70, 0.049, true],
    [70, 0.05, false],
    [40, 0.199, true],
    [40, 0.2, false],
    [25, 0.31, true],
    [25, 0.32, false],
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

  it('substitutes characters independently and preserves spaces at 20 IQ', () => {
    let i = 0
    const {
      players: [a],
      offer,
    } = setup(3, () => (++i % 5 === 0 ? 0.9 : 0.2))
    a.stats.iq = 20
    i = 0
    const card = offer(a, 'humans').cards[0]
    const view = displayWish(card)
    expect(view.name).not.toEqual(card.name)
    expect(card.obscured?.slice(0, 10)).toBe('1111011110')
    expect(view.name.split(' ')).toHaveLength(card.name.split(' ').length)
    expect(displayWish(offer(a, 'humans').cards[0])).toEqual(view)
  })
  it('follows curve F between the anchors and stops above 70 IQ', () => {
    expect(wingdingsChance(curve, -1)).toBe(1)
    expect(wingdingsChance(curve, 0)).toBe(1)
    expect(wingdingsChance(curve, 10)).toBeCloseTo(0.516375, 6)
    expect(wingdingsChance(curve, 20)).toBeCloseTo(0.362523, 6)
    expect(wingdingsChance(curve, 37.5)).toBeCloseTo(0.215378, 6)
    expect(wingdingsChance(curve, 40)).toBe(0.2)
    expect(wingdingsChance(curve, 60)).toBeCloseTo(0.091319, 6)
    expect(wingdingsChance(curve, 70)).toBe(0.05)
    expect(wingdingsChance(curve, 70.01)).toBe(0)
    expect(wingdingsChance(curve, 500)).toBe(0)
  })

  it('keeps independent slot rolls on reconnect, awards the saved flag once, and checks offer identity', () => {
    const rng = vi.fn(() => 0.99)
    const {
      players: [a],
      grant,
      offer,
      resolve,
      bus,
    } = setup(2, rng)
    const reward = vi.fn()
    bus.on('wish.progress', reward)
    grant(a, 'fluentInWingdings')
    a.stats.iq = 70
    rng.mockReturnValueOnce(0.04)
    const first = offer(a, 'humans')
    expect(first.cards.map((c) => c.wingdings)).toEqual([true, false, false])
    a.stats.iq = 0
    expect(offer(a, 'humans')).toBe(first)
    expect(resolve({ ...first }, [1], () => false)).toBe(false)
    for (const slots of [[-1], [3], [0.5], [NaN], [], [0, 1]])
      expect(resolve(first, slots, () => false)).toBe(false)
    expect(resolve(first, [0], () => false)).toBe(true)
    expect(resolve(first, [1], () => false)).toBe(false)
    expect(reward).toHaveBeenCalledExactlyOnceWith({ playerId: a.id, copies: 1 })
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
    const reward = vi.fn()
    bus.on('wish.progress', reward)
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
    expect(reward).not.toHaveBeenCalled()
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
    expect(reward).toHaveBeenCalledTimes(2)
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
    result('chess', false)
    bus.emit('genie.changed', { previousId: b.id, nextId: a.id })
    result('punch', true)
    expect(a.stats).toMatchObject({ strength: 9, piousness: 100, gold: 200, luck: 3 })
    expect(b.stats).toEqual(defaults.startingStats)
  })

  it('ignores non-voters and winning votes', () => {
    const {
      players: [a, b],
      grant,
      bus,
    } = setup()
    grant(a, 'iVotedForTheOtherOne')
    const reward = vi.fn()
    bus.on('wish.progress', reward)
    for (const votesByPlayer of [{ [b.id]: 'x' }, { [a.id]: 'y' }, { [a.id]: 'x' }]) {
      bus.emit('modifier.drawn', { selectedId: 'y', votesByPlayer })
    }
    expect(reward).toHaveBeenCalledExactlyOnceWith({ playerId: a.id, copies: 1 })
  })

  it('shares loss progress across copies and removes listeners on rematch', () => {
    const {
      players: [a, b],
      grant,
      bus,
      dispose,
      offer,
      resolve,
    } = setup()
    const complete = (id = a.id) => bus.emit('round.ended', { winners: [], losers: [id] })
    const initial = a.stats.piousness
    const reward = defaults.wishes.thoughtsAndPrayers.piousness
    grant(a, 'thoughtsAndPrayers')
    complete()
    complete(b.id)
    complete()
    grant(a, 'thoughtsAndPrayers')
    expect(a.stats.piousness).toBe(initial)
    complete()
    expect(a.stats.piousness).toBe(initial + 2 * reward)

    complete()
    complete()
    complete()
    expect(a.stats.piousness).toBe(initial + 4 * reward)
    const pending = offer(a, 'genie')
    dispose()
    expect(a.wishIds).toEqual([])
    expect(resolve(pending, [0], () => false)).toBe(false)
    // A newly granted copy must not restart a disposed listener on the old bus.
    const next = createWishes(defaults, [a, b], createBus(), () => 0)
    next.grant(a, 'thoughtsAndPrayers')
    dispose()
    expect(a.wishIds).toEqual(['thoughtsAndPrayers'])
    complete()
    complete()
    complete()
    expect(a.stats.piousness).toBe(initial + 4 * reward)
  })

  it('uses the game settings for displayed rewards, triggers and thresholds', () => {
    const options = structuredClone(defaults)
    options.wishes.leftmostWish.iq = 15
    options.wishes.thoughtsAndPrayers.lossesRequired = 1
    const initial = options.startingStats.piousness
    const {
      players: [a],
      grant,
      describe,
      bus,
    } = setup(2, () => 0, options)

    grant(a, 'thoughtsAndPrayers')
    grant(a, 'leftmostWish')
    expect(describe('leftmostWish').text).toContain('15 IQ')
    bus.emit('round.ended', { winners: [], losers: [a.id] })
    bus.emit('wish.chosen', { playerId: a.id, slot: 0 })
    expect(a.stats).toMatchObject({ iq: 115 })
    expect(a.stats.piousness).toBe(initial + options.wishes.thoughtsAndPrayers.piousness)
  })
})

describe('settings errors identify the failing field', () => {
  it.each([
    ['iq.wingdingsPercentByIQ.0', 99],
    ['iq.wingdingsPercentByIQ.40', 110],
    ['iq.wingdingsPercentByIQ.70', 21],
    ['iq.wingdingsPercentByIQ.1', 99],
    ['iq.lowIqLogScale', 0],
    ['deck.humanOfferSize', 1],
    ['deck.genieOfferSize', 14],
    ['deck.rarityWeights.legendary', -1],
    ['deck.randomAdditions', 1.5],
    ['deck.startingCommonCopies', 6],
    ['wishes.leftmostWish.iq', '2'],
    ['wishes.freshlySqueezed.rarity', 'extra'],
    ['wishes.thoughtsAndPrayers.lossesRequired', 0],
    ['wishes.thoughtsAndPrayers.lossesRequired', -2],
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
