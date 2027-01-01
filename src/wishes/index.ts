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
export const penaltyWish = (id: string, name: string, text: string): Wish => ({
  ...pick(id, name, text + ' Humans lose 5 more IQ on each of your wins.'),
  extraIqLoss: 5,
})
export function catalogFor(game: Game, player: PlayerState, genie: string) {
  return game.wishes(player.id === genie ? 'genie' : 'humans')
}
export function displayWish({ name, text }: PickOption, chance: number, random: Random) {
  let wingdings = false
  const render = (s: string) =>
    Array.from(s, (c) => {
      if (c === ' ' || !chance || (chance < 1 && random() >= chance)) return c
      wingdings = true
      return symbols(c)
    }).join('')
  return { name: render(name), text: render(text), wingdings }
}

export type Offer = { playerId: string; ids: string[]; prompt: Prompt }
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
export function eligibleWishes(game: Game, player: PlayerState, genie: string, humans = 1) {
  return catalogFor(game, player, genie).filter((w) => {
    const { minHumans = 0, anyWish } = w.requires ?? {}
    return (
      humans >= minHumans &&
      (!w.unique || !player.wishIds.includes(w.id)) &&
      (!anyWish || anyWish.some((id) => player.wishIds.includes(id)))
    )
  })
}

const tiers = [
  { rarity: 'common', weight: 4 },
  { rarity: 'rare', weight: 2 },
  { rarity: 'legendary', weight: 1 },
] as const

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
  chance: number,
  head: boolean,
): Offer {
  // Games with tiered wishes use weighted draws. Other games use a single rare slot.
  const pools = choices[0]?.rarity
    ? tiers.map(({ rarity, weight }) => ({ weight, cards: choices.filter((w) => w.rarity === rarity) }))
    : undefined
  const rare = !pools && !head && choices.find((w) => w.rare)
  const slot = rare && random() < 0.1 ? Math.floor(random() * size) : -1
  const pool = choices.filter((w) => !w.rare)
  const ids: string[] = [],
    items: Choice[] = []
  for (let i = 0; i < size; i++) {
    if (head) {
      ids.push('head')
      items.push({ name: 'BIG ORANGE HEAD!!!', rarity: 'head' })
      continue
    }
    const item = pools
      ? draw(pools, random)
      : rare && i === slot
        ? rare
        : pool.splice(Math.floor(random() * pool.length), 1)[0]
    ids.push(item.id)
    items.push(displayWish(item, chance, random))
  }
  return {
    playerId: player.id,
    ids,
    prompt: { id: '', items, picks: player.hasOrangeHead ? 2 : 1, draft: [], locked: false },
  }
}
