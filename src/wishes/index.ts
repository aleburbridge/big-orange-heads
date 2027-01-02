import type { Game, PickOption, PlayerState, Random, Rarity, Wish } from '../types'
import type { Choice, Prompt } from '../prompts'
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

export const pick = (id: string, name: string, text: string): PickOption => ({ id, name, text })
export const copies = (ids: readonly string[], id: string) => ids.filter((w) => w === id).length
export const wish = (
  rarity: Rarity,
  id: string,
  tags: readonly string[],
  name: string,
  text: string,
): Wish => ({
  ...pick(id, name, text),
  rarity,
  tags,
})
export const once = (...args: Parameters<typeof wish>): Wish => ({ ...wish(...args), unique: true })
export const penaltyWish = (
  rarity: Rarity,
  id: string,
  tags: readonly string[],
  name: string,
  text: string,
): Wish => ({
  ...wish(rarity, id, [...tags, 'low-iq'], name, text + ' Humans lose 5 more IQ on each of your wins.'),
  extraIqLoss: 5,
})
export const brainFood = wish(
  'rare',
  'brainFood',
  ['high-iq'],
  'Brain Food',
  'Gain 10 IQ when wishes are granted.',
)

export function catalogFor(game: Game, player: PlayerState, genie: string, twist?: string, offering = false) {
  const cards = game.wishes(player.id === genie ? 'genie' : 'humans', twist, {
    owned: player.wishIds,
    offering,
  })
  return player.id === genie ? cards : [...cards, brainFood]
}
export function displayWish({ name, text, rarity }: Wish, hasOrangeHead: boolean) {
  if (!hasOrangeHead) return { rarity, name, text, wingdings: false }

  // Start at the third character so the count rounds to the nearest fifth across both fields.
  let position = 0
  const render = (s: string) =>
    Array.from(s, (c) => {
      if (c === ' ') return c
      position++
      return position % 5 === 3 ? symbols(c) : c
    }).join('')
  const renderedName = render(name)
  const renderedText = render(text)
  return { rarity, name: renderedName, text: renderedText, wingdings: position >= 3 }
}

export type Offer = { playerId: string; ids: string[]; prompt: Prompt; wishSlots?: number[] }
export function menu(playerId: string, list: readonly PickOption[]): Offer {
  return {
    playerId,
    ids: list.map((i) => i.id),
    prompt: {
      id: '',
      items: list.map(({ name, text }) => ({ name, text })),
      picks: 1,
      draft: [],
      locked: false,
    },
  }
}
export function canTake(wish: Wish, owned: readonly string[], humans: number) {
  const { minHumans = 0, wishes = [], anyWish } = wish.requires ?? {}
  return (
    humans >= minHumans &&
    (!wish.unique || !owned.includes(wish.id)) &&
    wishes.every((id) => owned.includes(id)) &&
    (!anyWish || anyWish.some((id) => owned.includes(id)))
  )
}

function available(catalog: readonly Wish[], player: PlayerState, humans: number) {
  // Keep past IQ grants in the Wish Book and tag votes after a player gets a head.
  return catalog.filter(
    (w) => (!player.hasOrangeHead || w.id !== brainFood.id) && canTake(w, player.wishIds, humans),
  )
}

export function eligibleWishes(
  game: Game,
  player: PlayerState,
  genie: string,
  humans: number,
  twist?: string,
) {
  return available(catalogFor(game, player, genie, twist, true), player, humans)
}

const tiers = [
  { rarity: 'common', weight: 4 },
  { rarity: 'rare', weight: 2 },
  { rarity: 'legendary', weight: 1 },
] as const

export function isRarity(value: unknown): value is Rarity {
  return tiers.some((tier) => tier.rarity === value)
}

// With a 10% baseline, guided shares of 1/45, 2/15 and 5/18 give
// 12%, 22% and 35% matches. Interpolate between milestones.
const milestones = [
  [0, 0],
  [1, 1 / 45],
  [3, 2 / 15],
  [5, 5 / 18],
  [8, 0.4],
] as const

function influence(count: number) {
  for (let i = 1; i < milestones.length; i++) {
    const [end, high] = milestones[i]
    if (count > end) continue
    const [start, low] = milestones[i - 1]
    return low + ((count - start) / (end - start)) * (high - low)
  }
  return milestones[milestones.length - 1][1]
}

function tagShares(catalog: readonly Wish[], owned: readonly string[]) {
  const shares = new Map<string, number>()
  if (!owned.length) return shares
  const perCopy = influence(owned.length) / owned.length
  // Count copies against the full catalog, including uniques no longer eligible.
  for (const id of owned) {
    const { tags } = catalog.find((w) => w.id === id)!
    for (const tag of tags) shares.set(tag, (shares.get(tag) ?? 0) + perCopy / tags.length)
  }
  return shares
}

// Give each matched tag a slice of the same roll. The rest, including any
// unmatched shares, is uniform across all cards remaining in this tier.
function selectCard(cards: Wish[], shares: ReadonlyMap<string, number>, roll: number) {
  let ordinary = 1
  for (const [tag, share] of shares) {
    const matches = cards.filter((w) => w.tags.includes(tag))
    if (!matches.length) continue
    if (roll < share) return matches[Math.floor((roll / share) * matches.length)]
    ordinary -= share
    roll -= share
  }
  return cards[Math.min(cards.length - 1, Math.floor((roll / ordinary) * cards.length))]
}

// Weight nonempty tiers, regardless of how many wishes each contains.
function draw(
  pools: { weight: number; cards: Wish[] }[],
  shares: ReadonlyMap<string, number>,
  random: Random,
) {
  const available = pools.filter(({ cards }) => cards.length)
  let roll = random() * available.reduce((sum, pool) => sum + pool.weight, 0)
  for (const { weight, cards } of available) {
    roll -= weight
    if (roll < 0) {
      const card = selectCard(cards, shares, random())
      cards.splice(cards.indexOf(card), 1)
      return card
    }
  }
  throw Error('No wishes available')
}

export function offer(
  player: PlayerState,
  catalog: readonly Wish[],
  humans: number,
  size: number,
  random: Random,
  head: boolean,
): Offer {
  const shares = tagShares(catalog, head ? [] : player.wishIds)
  const choices = available(catalog, player, humans)
  const pools = tiers.map(({ rarity, weight }) => ({
    weight,
    cards: choices.filter((w) => w.rarity === rarity),
  }))
  const ids: string[] = [],
    items: Choice[] = []
  for (let i = 0; i < size; i++) {
    if (head) {
      ids.push('head')
      items.push({ name: 'BIG ORANGE HEAD!!!', rarity: 'head' })
      continue
    }
    const item = draw(pools, shares, random)
    ids.push(item.id)
    items.push(displayWish(item, player.hasOrangeHead))
  }
  return {
    playerId: player.id,
    ids,
    prompt: { id: '', items, picks: player.hasOrangeHead ? 2 : 1, draft: [], locked: false },
  }
}
