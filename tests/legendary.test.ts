import { it, expect } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createWishes, createBus, validateWishState, validateWishes } from '../src/wishes'
import { adjustStat, createPlayer, restorePlayer } from '../src/players'
import { openCopyShop } from '../src/wishes/copyShop'
import { nakamaScenario } from '../src/demo/scenario'
import { games } from '../src/catalog'
import { validateGameState } from '../src/gameState'

const high = () => 0.9999
function setup(size = 3, random = high) {
  const players = Array.from({ length: size }, (_, i) =>
    createPlayer(String(i), 'Player ' + i, defaults.startingStats),
  )
  const bus = createBus()
  const wishes = createWishes(defaults, players, bus, random)
  const [genie, a, b] = players
  return { players, genie, a, b, bus, wishes }
}

it('only charges IQ for strength earned through the one chosen partner, respecting the floor and head lock', () => {
  const { genie, a, b, wishes, bus } = setup()
  wishes.grant(a, 'myNakama')
  expect(() => wishes.choosePartner(a.id, a.id)).toThrow()
  wishes.choosePartner(a.id, b.id)
  expect(() => wishes.choosePartner(a.id, genie.id)).toThrow()
  expect(() => wishes.grant(b, 'myNakama')).toThrow(/already claimed/)
  adjustStat(a, bus.emit, 'strength', 20)
  adjustStat(genie, bus.emit, 'strength', 15)
  adjustStat(b, bus.emit, 'strength', 25)
  expect(a.stats).toMatchObject({ iq: 100, strength: 22 })
  adjustStat(b, bus.emit, 'strength', -10)
  adjustStat(b, bus.emit, 'strength', 0)
  adjustStat(a, bus.emit, 'strength', 1)
  expect(a.stats).toMatchObject({ iq: 100, strength: 23 })
  adjustStat(b, bus.emit, 'strength', 1)
  expect(a.stats).toMatchObject({ iq: 99, strength: 24 })
  a.stats.iq = 0
  for (let i = 0; i < 2; i++) adjustStat(b, bus.emit, 'strength', 4)
  expect(a.stats.iq).toBe(0)
  a.hasOrangeHead = true
  for (let i = 0; i < 2; i++) adjustStat(b, bus.emit, 'strength', 4)
  expect(a.stats).toMatchObject({ iq: 0, strength: 28 })
})

it('deals each Legendary once across seven hands and replenishes a full table after removal', () => {
  const { players, genie, wishes } = setup(8)
  const humans = players.slice(1)
  const hands = humans.map((p) => wishes.offer(p, 'humans'))
  const unique = hands.flatMap((h) => h.cards.filter((c) => c.rarity === 'legendary'))
  expect(unique.map((c) => c.id).sort()).toEqual(['fluentInWingdings', 'myNakama'])
  const saved = wishes.checkpoint()
  validateWishState(
    saved,
    defaults,
    players.map((p) => p.checkpoint()),
    humans.map((p) => p.id),
    genie.id,
  )
  const roster = players.map((p) => restorePlayer(p.checkpoint()))
  const resumed = createWishes(defaults, roster, createBus(), high, saved)
  for (const hand of resumed.offers()) {
    const pick = hand.cards.findIndex((c) => c.id === 'myNakama')
    resumed.resolve(hand, [pick === -1 ? 0 : pick], () => false)
  }
  const [choice] = resumed.partnerChoices()
  resumed.choosePartner(choice.playerId, genie.id)
  const { deck } = resumed.checkpoint()
  expect(deck.discard).toHaveLength(21)
  expect(deck.discard.some((c) => c.wishId === 'myNakama')).toBe(false)
  expect(deck.discard.some((c) => c.wishId === 'fluentInWingdings')).toBe(true)
  const genieOffer = resumed.offer(roster[0], 'genie')
  expect(genieOffer.cards.some((c) => c.id === 'myNakama')).toBe(false)
  const index = genieOffer.cards.findIndex((c) => c.id === 'fluentInWingdings')
  expect(index).toBeGreaterThanOrEqual(0)
  resumed.resolve(genieOffer, [index], () => false)
  const final = resumed.checkpoint()
  validateWishState(
    final,
    defaults,
    roster.map((p) => p.checkpoint()),
    [],
    genie.id,
  )
  expect(final.deck.claimed).toHaveLength(2)
  const dealt = roster.slice(1).flatMap((p) => resumed.offer(p, 'humans').cards)
  expect(dealt).toHaveLength(21)
  expect(dealt.some((c) => c.rarity === 'legendary')).toBe(false)
})

it.each([true, false])('blocks future Genie draws with a physical copy present = %s', (physical) => {
  const { players, genie, wishes } = setup(3, physical ? high : () => 0)
  const id = 'fluentInWingdings'
  const before = wishes.checkpoint().deck.draw
  expect(before.some((c) => c.wishId === id)).toBe(physical)
  wishes.grant(genie, id)
  const saved = wishes.checkpoint()
  expect(saved.deck.draw).toEqual(before.filter((c) => c.wishId !== id))
  const restored = createWishes(defaults, players, createBus(), high, saved)
  expect(restored.offer(genie, 'genie').cards.some((c) => c.id === id)).toBe(false)
})

it('refuses Legendary purchases even on a valid mixed inventory offer', () => {
  const { a, wishes } = setup()
  const shop = openCopyShop('round', defaults.balance, wishes)
  a.stats.gold = 500
  wishes.grant(a, 'fluentInWingdings')
  expect(shop.offer(a)).toBeUndefined()
  wishes.grant(a, 'leftmostWish')
  const offer = shop.offer(a)!
  expect(shop.buy(a, offer.id, 'fluentInWingdings')).toBe(false)
  expect(a.stats.gold).toBe(500)
  expect(shop.buy(a, offer.id, 'leftmostWish')).toBe(true)
  expect(a.stats.gold).toBe(0)
})

it('rejects duplicate claims, invalid partners and impossible saved progress', () => {
  const saved = nakamaScenario(defaults)
  const corrupt = () => structuredClone(saved)
  const dupe = corrupt()
  dupe.players[1].wishIds.push('myNakama')
  expect(() => validateGameState(dupe, games)).toThrow(/legendary owners/)
  const returned = corrupt()
  returned.wishes.deck.draw[0].wishId = 'myNakama'
  expect(() => validateGameState(returned, games)).toThrow(/legendary cards/)
  const self = corrupt()
  self.wishes.activations[0].partnerId = self.players[0].id
  expect(() => validateGameState(self, games)).toThrow(/wish partner/)
  const bad = corrupt()
  bad.wishes.activations[0].progress.remainder = 2
  expect(() => validateGameState(bad, games)).toThrow(/wish progress/)
  const settings = structuredClone(defaults)
  settings.wishes.myNakama.rarity = 'common'
  expect(() => validateWishes(settings)).toThrow(/myNakama.rarity/)
})
