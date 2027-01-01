import type { Random } from './types'
import type { WishView } from './wishes'

export type Choice = {
  name: string
  text?: string
  rarity?: WishView['rarity']
  wingdings?: boolean
}
export type Prompt = {
  id: string
  title?: string
  items: Choice[]
  picks: number
  draft: number[]
  locked: boolean
}
export function updateDraft(prompt: Prompt, slots: unknown, confirm: boolean) {
  if (
    prompt.locked ||
    !Array.isArray(slots) ||
    slots.length > prompt.picks ||
    (confirm && slots.length !== prompt.picks) ||
    new Set(slots).size !== slots.length ||
    !slots.every((n) => Number.isInteger(n) && n >= 0 && n < prompt.items.length)
  )
    return false
  prompt.draft = [...slots].sort((a, b) => a - b)
  prompt.locked = confirm
  return true
}
export function fill(prompt: Prompt, random: Random) {
  const available = prompt.items.map((_, i) => i).filter((i) => !prompt.draft.includes(i))
  const slots = [...prompt.draft]
  while (slots.length < prompt.picks)
    slots.push(available.splice(Math.floor(random() * available.length), 1)[0])
  updateDraft(prompt, slots, true)
}
// One uniform draw from the ballots preserves each option's exact share.
export function drawVote(votes: Record<string, string>, random: Random) {
  const ballots = Object.values(votes)
  return ballots[Math.floor(random() * ballots.length)]
}
