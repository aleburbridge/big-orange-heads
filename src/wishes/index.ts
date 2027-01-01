import type { Game, PickOption, PlayerState, Random, Wish } from '../types'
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
export const penaltyWish = (id: string, name: string, text: string): Wish => ({
  ...pick(id, name, text + ' Humans lose 5 more IQ on each of your wins.'),
  extraIqLoss: 5,
})
export function catalogFor(game: Game, player: PlayerState, genie: string, twist?: string) {
  return game.wishes(player.id === genie ? 'genie' : 'humans', twist)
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
  return catalogFor(game, player, genie, twist).filter((w) => canTake(w, player.wishIds, humans))
}
export function offer(
  player: PlayerState,
  choices: readonly Wish[],
  size: number,
  random: Random,
  chance: number,
  head: boolean,
): Offer {
  // A rare wish replaces a uniformly chosen slot, regardless of hand size.
  // Forced heads and games without rare cards consume no extra draws.
  const rare = !head && choices.find((w) => w.rare)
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
    const item = rare && i === slot ? rare : pool.splice(Math.floor(random() * pool.length), 1)[0]
    ids.push(item.id)
    items.push(displayWish(item, chance, random))
  }
  return {
    playerId: player.id,
    ids,
    prompt: { id: '', items, picks: player.hasOrangeHead ? 2 : 1, draft: [], locked: false },
  }
}
