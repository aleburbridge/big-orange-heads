import type { On, Options, Player, Random, Side } from '../types'
import { createCatalog, type PickEvent, type Rarity } from './catalog'
import { createDeck } from './deck'
import type { Bus } from './events'
import { validateWishes, wingdingsChance } from './options'

export { createBus, type Bus } from './events'
export { createPlayer, chooseGenie } from './players'
export { validateWishes, wingdingsChance } from './options'
export { createCatalog, type Card, type Wish, type Rarity } from './catalog'

export type WishView = {
  id: string
  name: string
  text: string
  rarity: Rarity | 'head'
  wingdings: boolean
}
export type WishOffer = { playerId: string; picks: number; cards: WishView[] }

// Wingdings character codes 33–126 as Unicode, rendered with bundled symbols.
// Equivalents: https://alanwood.net/demos/wingdings.html
const glyphs = Array.from(
  '🖉✂✁👓🕭🕮🕯🕿✆🖂🖃📪📫📬📭📁📂📄🗏🗐🗄⌛🖮🖰🖲🖳🖴🖫🖬✇✍🖎✌👌👍👎☜☞☝☟🖐☺😐☹💣☠🏳🏱✈☼💧❄🕆✞🕈✠✡☪☯ॐ☸♈♉♊♋♌♍♎♏♐♑♒♓🙰🙵●🔾■□🞐❑❒⬧⧫◆❖⬥⌧⮹⌘🏵🏶🙶🙷',
)
export function symbols(value: string) {
  return Array.from(value.replaceAll('’', "'"), (c) =>
    c === ' ' ? ' ' : (glyphs[c.charCodeAt(0) - 33] ?? '◆') + '\uFE0E',
  ).join('')
}

// Keep the source words and slot identity on the host until reveal.
export function displayWish(card: WishView, hidden = card.wingdings) {
  const { name, text, rarity } = card
  return {
    name: hidden ? symbols(name) : name,
    text: hidden ? symbols(text) : text,
    rarity,
    wingdings: hidden,
  }
}

const head: WishView = {
  id: 'bigOrangeHead',
  name: 'BIG ORANGE HEAD!!!',
  text: 'BIG ORANGE HEAD!!!',
  rarity: 'head',
  wingdings: false,
}

export function createWishes(options: Options, players: readonly Player[], bus: Bus, rng: Random) {
  validateWishes(options)
  const catalog = createCatalog(options.wishes)
  const byId = new Map(catalog.map((card) => [card.id, card]))
  const deck = createDeck(options.deck, catalog, players.length - 1, rng)
  const active = new Map<string, { player: Player; offer: WishOffer; hand?: ReturnType<typeof deck.deal> }>()
  const unsubscribe: (() => void)[] = []
  let ended = false
  const on: On = (name, listener) => {
    const remove = bus.on(name, listener)
    unsubscribe.push(remove)
    return remove
  }

  function describe(id: string): WishView {
    if (id === head.id) return { ...head }
    const card = byId.get(id)
    if (!card) throw new Error('Unknown wish ' + id)
    return { id, name: card.name, text: card.text, rarity: card.rarity, wingdings: false }
  }

  function grant(player: Player, id: string) {
    if (ended) return
    const card = byId.get(id)
    if (!card) throw new Error('Unknown wish ' + id)
    const first = !player.wishIds.includes(id)
    player.wishIds.push(id)
    if (first) {
      const copies = () => player.wishIds.filter((wishId) => wishId === id).length
      card.activate(player, on, bus.emit, copies)
    }
  }

  function offer(player: Player, side: Side): WishOffer {
    if (ended || !players.includes(player)) throw new Error('No active player for this offer')
    const existing = active.get(player.id)
    if (existing) return existing.offer

    const hand = side === 'humans' ? deck.deal() : undefined
    const ids = hand ? hand.map((copy) => copy.wishId) : deck.genieOptions()
    const replacement = side === 'humans' && !player.hasOrangeHead && player.stats.iq === 0
    const chance = wingdingsChance(options.iq.wingdingsPercentByIQ, player.stats.iq)
    const cards = ids.map((id) =>
      replacement ? { ...head } : { ...describe(id), wingdings: rng() < chance },
    )
    const value = { playerId: player.id, picks: player.hasOrangeHead ? 2 : 1, cards }
    active.set(player.id, { player, offer: value, hand })
    return value
  }

  // The host keeps this object. Phones submit slot numbers, never replacement cards.
  function resolve(value: WishOffer, slots: readonly number[], checkVictory: () => boolean) {
    const entry = active.get(value.playerId)
    if (ended || !entry || entry.offer !== value) return false
    if (slots.length !== value.picks || new Set(slots).size !== slots.length) return false
    if ([...slots].some((slot) => !Number.isInteger(slot) || slot < 0 || slot >= value.cards.length))
      return false
    active.delete(value.playerId)
    const { player, hand } = entry
    if (hand) deck.release(hand)

    for (const slot of [...slots].sort((a, b) => a - b)) {
      const { id, wingdings } = value.cards[slot]
      if (id === head.id) {
        player.hasOrangeHead = true
        if (checkVictory()) {
          dispose()
          break
        }
        bus.emit('head.gained', { playerId: player.id })
      }
      const event: PickEvent = {
        playerId: player.id,
        wishId: id,
        slot,
        optionCount: value.cards.length,
        wingdings,
      }
      bus.emit('wish.chosen', event)
      if (ended) break
      if (id !== head.id) {
        grant(player, id)
        if (!hand) deck.insert(id)
      }
    }
    return true
  }

  function dispose() {
    if (ended) return
    ended = true
    for (const remove of unsubscribe.splice(0)) remove()
    for (const player of players) player.wishIds.length = 0
    for (const { hand } of active.values()) if (hand) deck.release(hand)
    active.clear()
  }

  return { offer, resolve, grant, describe, dispose }
}
