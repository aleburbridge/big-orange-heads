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
export const wish = (rarity: Rarity, id: string, name: string, text: string): Wish => ({
  ...pick(id, name, text),
  rarity,
})
export const once = (...args: Parameters<typeof wish>): Wish => ({ ...wish(...args), unique: true })
export const penaltyWish = (rarity: Rarity, id: string, name: string, text: string): Wish => ({
  ...wish(rarity, id, name, text + ' Humans lose 5 more IQ on each of your wins.'),
  extraIqLoss: 5,
})
export function catalogFor(game: Game, player: PlayerState, genie: string, twist?: string, offering = false) {
  return game.wishes(player.id === genie ? 'genie' : 'humans', twist, { owned: player.wishIds, offering })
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

export function eligibleWishes(
  game: Game,
  player: PlayerState,
  genie: string,
  humans: number,
  twist?: string,
) {
  return catalogFor(game, player, genie, twist, true).filter((w) => canTake(w, player.wishIds, humans))
}

const tiers = [
  { rarity: 'common', weight: 4 },
  { rarity: 'rare', weight: 2 },
  { rarity: 'legendary', weight: 1 },
] as const

export function isRarity(value: unknown): value is Rarity {
  return tiers.some((tier) => tier.rarity === value)
}

// Weight nonempty tiers, regardless of how many wishes each contains.
function draw(pools: { weight: number; cards: Wish[] }[], random: Random) {
  const available = pools.filter(({ cards }) => cards.length)
  let roll = random() * available.reduce((sum, pool) => sum + pool.weight, 0)
  for (const { weight, cards } of available) {
    roll -= weight
    if (roll < 0) return cards.splice(Math.floor(random() * cards.length), 1)[0]
  }
  throw Error('No wishes available')
}

export function offer(
  player: PlayerState,
  choices: readonly Wish[],
  size: number,
  random: Random,
  head: boolean,
): Offer {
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
    const item = draw(pools, random)
    ids.push(item.id)
    items.push(displayWish(item, player.hasOrangeHead))
  }
  return {
    playerId: player.id,
    ids,
    prompt: { id: '', items, picks: player.hasOrangeHead ? 2 : 1, draft: [], locked: false },
  }
}
