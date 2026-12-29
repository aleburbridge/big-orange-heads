import type { Options, Random } from '../types'
import type { Card } from './catalog'
import { tiers } from './options'

type Copy = { copyId: number; wishId: string }

function shuffle<T>(items: T[], rng: Random) {
  for (let at = items.length - 1; at > 0; at--) {
    const other = Math.floor(rng() * (at + 1))
    ;[items[at], items[other]] = [items[other], items[at]]
  }
  return items
}

export function createDeck(settings: Options['deck'], catalog: Card[], humanCount: number, rng: Random) {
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

  const draw: Copy[] = []
  const discard: Copy[] = []
  let serial = 0
  function copy(wishId: string): Copy {
    return { copyId: ++serial, wishId }
  }

  const common = catalog.filter((card) => card.rarity === 'common')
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
  for (let i = 0; i < settings.randomAdditions; i++) draw.push(copy(sample(others).id))
  shuffle(draw, rng)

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
    const pool = [...catalog]
    const cards: string[] = []
    while (cards.length < settings.genieOfferSize) {
      const card = sample(pool)
      pool.splice(pool.indexOf(card), 1)
      cards.push(card.id)
    }
    return cards
  }

  function insert(wishId: string) {
    draw.splice(Math.floor(rng() * (draw.length + 1)), 0, copy(wishId))
  }

  return {
    deal,
    release,
    genieOptions,
    insert,
    draw: draw as readonly Copy[],
    discard: discard as readonly Copy[],
  }
}
