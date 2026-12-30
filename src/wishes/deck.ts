import type { Options, Random } from '../types'
import type { Card } from './catalog'
import { tiers } from './options'
import { check, checkIds, count } from '../checkpoint'

export type Copy = { copyId: number; wishId: string }

// A Genie can claim a design that never had a physical copy.
type Claim = { wishId: string; copyId?: number }
export type DeckState = { draw: Copy[]; discard: Copy[]; serial: number; claimed: Claim[] }

export function validateDeck(deck: DeckState, held: Copy[], catalog: Map<string, Card>, minimum: number) {
  const copies = [...deck.draw, ...deck.discard, ...held]
  const unique = [...catalog.values()].filter((c) => c.rarity === 'legendary').map((c) => c.id)
  const retired = deck.claimed.flatMap((c) => (c.copyId === undefined ? [] : [c.copyId]))
  const allIds = [...copies.map((c) => c.copyId), ...retired]
  check(allIds.length === deck.serial && copies.length >= minimum, 'missing wish cards')
  check(
    new Set(allIds).size === allIds.length &&
      allIds.every((id) => count(id) && id > 0 && id <= deck.serial) &&
      copies.every((c) => catalog.has(c.wishId)),
    'wish deck copies',
  )
  checkIds(
    'legendary cards',
    [
      ...deck.claimed.map((c) => c.wishId),
      ...copies.filter((c) => unique.includes(c.wishId)).map((c) => c.wishId),
    ],
    unique,
  )
}

function shuffle<T>(items: T[], rng: Random) {
  for (let at = items.length - 1; at > 0; at--) {
    const other = Math.floor(rng() * (at + 1))
    ;[items[at], items[other]] = [items[other], items[at]]
  }
  return items
}

export function createDeck(
  settings: Options['deck'],
  catalog: Card[],
  humanCount: number,
  rng: Random,
  saved?: DeckState,
) {
  function sample(pool: Card[]) {
    const groups = tiers
      .map((tier) => ({
        weight: settings.rarityWeights[tier],
        cards: pool.filter((card) => card.rarity === tier),
      }))
      .filter((group) => group.cards.length && group.weight > 0)
    let threshold = rng() * groups.reduce((sum, group) => sum + group.weight, 0)
    for (const group of groups) {
      threshold -= group.weight
      if (threshold < 0) return group.cards[Math.floor(rng() * group.cards.length)]
    }
    throw new Error('No eligible wishes for deck.rarityWeights')
  }

  const draw: Copy[] = structuredClone(saved?.draw ?? [])
  const discard: Copy[] = structuredClone(saved?.discard ?? [])
  let serial = saved?.serial ?? 0
  function copy(wishId: string): Copy {
    return { copyId: ++serial, wishId }
  }

  const claimed = structuredClone(saved?.claimed ?? [])
  const common = catalog.filter((card) => card.rarity === 'common')
  const legendary = new Set(catalog.filter((card) => card.rarity === 'legendary').map((c) => c.id))
  const taken = (id: string) => claimed.some((c) => c.wishId === id)
  const minimum = settings.humanOfferSize * humanCount
  if (!saved) {
    const others = catalog.filter((card) => card.rarity !== 'common')
    const copies = Math.max(
      settings.startingCommonCopies,
      settings.humanOfferSize * humanCount - settings.randomAdditions,
    )
    for (const card of common) draw.push(copy(card.id))
    while (draw.length < copies) {
      const pass = shuffle([...common], rng)
      for (const card of pass.slice(0, copies - draw.length)) draw.push(copy(card.id))
    }
    for (let i = 0; i < settings.randomAdditions; i++) {
      const card = sample(others)
      draw.push(copy(card.id))
      if (card.rarity === 'legendary') others.splice(others.indexOf(card), 1)
    }
    shuffle(draw, rng)
  }

  // A dealt copy stays outside both piles until that exact hand closes.
  const held = new Set<Copy[]>()
  function deal() {
    if (draw.length + discard.length < settings.humanOfferSize)
      throw new Error('All remaining cards are in play')
    const hand: Copy[] = []
    for (let i = 0; i < settings.humanOfferSize; i++) {
      if (!draw.length) draw.push(...shuffle(discard.splice(0), rng))
      hand.push(draw.pop()!)
    }
    held.add(hand)
    return hand
  }

  function release(hand: Copy[]) {
    if (held.delete(hand)) discard.push(...hand)
  }

  function genieOptions() {
    const pool = catalog.filter((card) => !taken(card.id))
    const cards: string[] = []
    while (cards.length < settings.genieOfferSize) {
      const card = sample(pool)
      pool.splice(pool.indexOf(card), 1)
      cards.push(card.id)
    }
    return cards
  }

  // Called after releasing the resolving hand, before granting the wish.
  function claim(wishId: string) {
    if (!legendary.has(wishId)) return
    if (taken(wishId)) throw Error('Legendary wish already claimed: ' + wishId)
    if ([...held].some((hand) => hand.some((c) => c.wishId === wishId)))
      throw Error('Legendary wish is still in play')
    const pile = draw.some((c) => c.wishId === wishId) ? draw : discard
    const index = pile.findIndex((c) => c.wishId === wishId)
    const removed = index < 0 ? undefined : pile.splice(index, 1)[0]
    claimed.push({ wishId, copyId: removed?.copyId })
    // Preserve enough physical cards for the next simultaneous deal.
    if (removed && draw.length + discard.length + held.size * settings.humanOfferSize < minimum)
      discard.push(copy(common[Math.floor(rng() * common.length)].id))
  }

  function insert(wishId: string) {
    if (legendary.has(wishId)) return
    draw.splice(Math.floor(rng() * (draw.length + 1)), 0, copy(wishId))
  }

  return {
    checkpoint: (): DeckState => structuredClone({ draw, discard, serial, claimed }),
    restoreHand: (hand: Copy[]) => held.add(hand),
    deal,
    release,
    genieOptions,
    insert,
    claim,
    draw: draw as readonly Copy[],
    discard: discard as readonly Copy[],
  }
}
