import type { On, Options, Player, PlayerState, Random, Side } from '../types'
import { createCatalog, type PickEvent, type Rarity, type WishProgress } from './catalog'
import { createDeck, validateDeck, type Copy, type DeckState } from './deck'
import { check, checkIds } from '../checkpoint'
import type { Bus } from '../events'
import { validateWishes, wingdingsChance } from './options'

export { createBus, type Bus } from '../events'
export { createPlayer } from '../players'
export { validateWishes, wingdingsChance } from './options'
export { createCatalog, type Card, type Wish, type Rarity } from './catalog'

export type WishView = {
  id: string
  name: string
  text: string
  rarity: Rarity | 'head'
  wingdings: boolean
  obscured?: string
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
  const { name, text, rarity, obscured } = card
  let i = 0
  const render = (value: string) =>
    !hidden
      ? value
      : !obscured
        ? symbols(value)
        : Array.from(value, (c) => (c === ' ' ? c : obscured[i++] === '1' ? symbols(c) : c)).join('')
  return {
    name: render(name),
    text: render(text),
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

type Activation = { playerId: string; wishId: string; progress: WishProgress; partnerId?: string }
const letters = (card: { name: string; text: string }) =>
  Array.from((card.name + card.text).replaceAll(' ', ''))
type Deal = { playerId: string; wingdings: boolean[]; obscured: string[] } & (
  { hand: Copy[]; replacement: boolean; ids?: never } | { ids: string[]; hand?: never; replacement?: never }
)
export type WishState = {
  deck: DeckState
  activations: Activation[]
  pending: Deal[]
}

export function validateWishState(
  saved: WishState,
  options: Options,
  players: PlayerState[],
  recipients: string[],
  genie: string,
  partnerSeats: string[] = [],
  ended = false,
) {
  const cards = new Map(createCatalog(options.wishes).map((c) => [c.id, c]))
  const known = new Set(cards.keys())
  const unpaired: string[] = []
  const claimed = saved.deck.claimed.map((c) => c.wishId)
  const owned = players.flatMap((p) => p.wishIds).filter((id) => cards.get(id)?.rarity === 'legendary')
  checkIds('legendary owners', owned, claimed, !ended)
  const owners = new Map(players.map((p) => [p.id, new Set(p.wishIds)]))
  for (const { playerId, wishId, progress, partnerId } of saved.activations) {
    check(
      known.has(wishId) && owners.get(playerId)?.delete(wishId),
      'unexpected wish activation for ' + playerId,
    )
    const card = cards.get(wishId)!
    check(
      progress && typeof progress === 'object' && !Array.isArray(progress) && card.valid(progress),
      'wish progress',
    )
    if (card.requiresPartner && partnerId === undefined) unpaired.push(playerId)
    else
      check(
        card.requiresPartner
          ? partnerId !== undefined && partnerId !== playerId && owners.has(partnerId)
          : partnerId === undefined,
        'wish partner',
      )
  }
  checkIds('pending partners', unpaired, partnerSeats, true)
  for (const [id, missing] of owners) check(!missing.size, 'missing wish activation for ' + id)
  checkIds(
    'pending wish recipients',
    saved.pending.map((p) => p.playerId),
    recipients,
    true,
  )
  const held: Copy[] = []
  for (const deal of saved.pending) {
    const { playerId, wingdings, hand, replacement, ids } = deal
    const human = playerId !== genie
    const size = human ? options.deck.humanOfferSize : options.deck.genieOfferSize
    check(!('offer' in deal), 'duplicate wish offer')
    check(
      Array.isArray(wingdings) &&
        wingdings.length === size &&
        wingdings.every((flag) => typeof flag === 'boolean'),
      'wish offer flags',
    )
    if (human) {
      check(Array.isArray(hand) && hand.length === size && ids === undefined, 'wish hand size')
      const owner = players.find((p) => p.id === playerId)!
      check(
        typeof replacement === 'boolean' &&
          (!replacement || (!owner.hasOrangeHead && !wingdings.some(Boolean))),
        'wish replacement',
      )
      // Only a head guarantees IQ stayed locked from the original deal.
      if (owner.hasOrangeHead) check(wingdings.every(Boolean), 'readable wish for orange head')
      held.push(...hand)
    } else {
      check(
        Array.isArray(ids) && ids.length === size && hand === undefined && replacement === undefined,
        'Genie wish hand',
      )
      checkIds(
        'Genie wish options',
        ids,
        [...known].filter((id) => !claimed.includes(id)),
      )
    }
    const source = hand ? hand.map((copy) => copy.wishId) : ids
    check(
      Array.isArray(deal.obscured) &&
        deal.obscured.length === size &&
        source.every((id, i) => {
          const mask = deal.obscured[i]
          const card = cards.get(id)
          return (
            card &&
            typeof mask === 'string' &&
            /^[01]+$/.test(mask) &&
            mask.length === letters(card).length &&
            mask.includes('1') === wingdings[i] &&
            (!players.find((p) => p.id === playerId)?.hasOrangeHead || !mask.includes('0'))
          )
        }),
      'wish character masks',
    )
  }
  validateDeck(saved.deck, held, cards, options.deck.humanOfferSize * (players.length - 1))
}

export function initialWishes(options: Options, count: number, rng: Random): WishState {
  validateWishes(options)
  const deck = createDeck(options.deck, createCatalog(options.wishes), count - 1, rng)
  return { deck: deck.checkpoint(), activations: [], pending: [] }
}

// A match resolves locked choices together, in a single shuffled order.
export function createWishes(...args: Parameters<typeof createWishEngine>) {
  const { resolve, ...wishes } = createWishEngine(...args)
  return wishes
}

export function createWishEngine(
  options: Options,
  players: readonly Player[],
  bus: Bus,
  rng: Random,
  saved?: WishState,
) {
  validateWishes(options)
  const catalog = createCatalog(options.wishes)
  const byId = new Map(catalog.map((card) => [card.id, card]))
  const deck = createDeck(options.deck, catalog, players.length - 1, rng, saved?.deck)
  const active = new Map<string, { player: Player; offer: WishOffer; deal: Deal }>()
  const unsubscribe: (() => void)[] = []
  let ended = false
  const on: On = (name, listener) => {
    const remove = bus.on(name, listener)
    unsubscribe.push(remove)
    return remove
  }

  function describe(id: string, playerId?: string): WishView {
    if (id === head.id) return { ...head }
    const card = byId.get(id)
    if (!card) throw new Error('Unknown wish ' + id)
    const partnerId =
      playerId && card.requiresPartner
        ? activations.find((a) => a.playerId === playerId && a.wishId === id)?.partnerId
        : undefined
    const text = partnerId ? 'Partner: ' + owner(partnerId).name + '. ' + card.text : card.text
    return { id, name: card.name, text, rarity: card.rarity, wingdings: false }
  }

  // Registration order affects chained events. Rebind listeners without granting a copy.
  const activations: Activation[] = structuredClone(saved?.activations ?? [])
  function attach(player: Player, activation: Activation) {
    const { wishId, progress } = activation
    const card = byId.get(wishId)
    if (!card) throw new Error('Unknown wish ' + wishId)
    const copies = () => player.wishIds.filter((id) => id === wishId).length
    card.activate(player, on, bus.emit, copies, progress, () => activation.partnerId)
  }
  function owner(id: string) {
    const player = players.find((p) => p.id === id)
    if (!player) throw Error('Unknown wish owner ' + id)
    return player
  }
  for (const activation of activations) attach(owner(activation.playerId), activation)
  function open(deal: Deal): WishOffer {
    const { playerId, wingdings, hand, replacement } = deal
    const player = owner(playerId)
    const ids = hand ? hand.map((copy) => copy.wishId) : deal.ids
    const cards = ids.map((id, i) =>
      replacement ? { ...head } : { ...describe(id), wingdings: wingdings[i], obscured: deal.obscured[i] },
    )
    const offer = { playerId, picks: player.hasOrangeHead ? 2 : 1, cards }
    active.set(playerId, { player, offer, deal })
    return offer
  }
  for (const deal of structuredClone(saved?.pending ?? [])) {
    if (deal.hand) deck.restoreHand(deal.hand)
    open(deal)
  }
  function checkpoint(): WishState {
    return {
      deck: deck.checkpoint(),
      activations: structuredClone(activations),
      pending: structuredClone(Array.from(active.values(), ({ deal }) => deal)),
    }
  }

  function grant(player: Player, id: string) {
    if (ended) return
    const card = byId.get(id)
    if (!card) throw new Error('Unknown wish ' + id)
    deck.claim(id)
    const first = !player.wishIds.includes(id)
    player.wishIds.push(id)
    if (first) {
      const activation = { playerId: player.id, wishId: id, progress: card.initial() }
      activations.push(activation)
      attach(player, activation)
    }
  }

  function needsPartner(a: Activation) {
    return a.partnerId === undefined && byId.get(a.wishId)?.requiresPartner
  }
  function partnerChoices() {
    return activations.filter(needsPartner).map((a) => ({
      playerId: a.playerId,
      wish: byId.get(a.wishId)!.name,
      candidates: players.filter((p) => p.id !== a.playerId).map((p) => ({ id: p.id, name: p.name })),
    }))
  }
  function choosePartner(playerId: string, partnerId: string) {
    const activation = activations.find((a) => a.playerId === playerId && needsPartner(a))
    if (!activation || playerId === partnerId || !players.some((p) => p.id === partnerId))
      throw Error('Invalid wish partner')
    activation.partnerId = partnerId
  }

  function offer(player: Player, side: Side): WishOffer {
    if (ended || !players.includes(player)) throw new Error('No active player for this offer')
    const existing = active.get(player.id)
    if (existing) return existing.offer

    const playerId = player.id
    const chance = wingdingsChance(options.iq.wingdingsPercentByIQ, player.stats.iq)
    function visibility(ids: string[], replacement = false) {
      const obscured = ids.map((id) =>
        letters(describe(id))
          .map(() => (!replacement && rng() < chance ? '1' : '0'))
          .join(''),
      )
      return { obscured, wingdings: obscured.map((bits) => bits.includes('1')) }
    }
    if (side === 'genie') {
      const ids = deck.genieOptions()
      return open({ playerId, ids, ...visibility(ids) })
    }
    const hand = deck.deal()
    const replacement = !player.hasOrangeHead && player.stats.iq === 0
    return open({
      playerId,
      hand,
      replacement,
      ...visibility(
        hand.map((c) => c.wishId),
        replacement,
      ),
    })
  }

  // The host keeps this object. Phones submit slot numbers, never replacement cards.
  function resolve(value: WishOffer, slots: readonly number[], checkVictory: () => boolean) {
    const entry = active.get(value.playerId)
    if (ended || !entry || entry.offer !== value) return false
    if (slots.length !== value.picks || new Set(slots).size !== slots.length) return false
    if ([...slots].some((slot) => !Number.isInteger(slot) || slot < 0 || slot >= value.cards.length))
      return false
    active.delete(value.playerId)
    const { player, deal } = entry
    const { hand } = deal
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

  function resolveAll(
    choices: ReadonlyMap<string, { locked: boolean; draft: readonly number[] }>,
    checkVictory: () => boolean,
  ) {
    const reveal = players
      .filter((p) => active.has(p.id))
      .map(({ id, name }) => {
        const choice = choices.get(id)
        if (!choice?.locked) throw Error('Missing locked wish for ' + id)
        const { cards } = active.get(id)!.offer
        return { name, cards: choice.draft.map((slot) => cards[slot].name) }
      })

    // Shuffle once, from a stable order independent of seating and confirmation time.
    const order = [...active.keys()].sort()
    for (let i = 0; i < order.length - 1; i++) {
      const j = i + Math.floor(rng() * (order.length - i))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    for (const id of order) {
      resolve(active.get(id)!.offer, choices.get(id)!.draft, checkVictory)
      if (ended) break
    }
    return reveal
  }

  function dispose() {
    if (ended) return
    ended = true
    for (const remove of unsubscribe.splice(0)) remove()
    for (const player of players) player.wishIds.length = 0
    for (const { deal } of active.values()) if (deal.hand) deck.release(deal.hand)
    active.clear()
    activations.length = 0
  }

  return {
    offer,
    offers: () => Array.from(active.values(), (entry) => entry.offer),
    resolve,
    resolveAll,
    partnerChoices,
    choosePartner,
    grant,
    describe,
    checkpoint,
    dispose,
  }
}
