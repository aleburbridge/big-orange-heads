import { showdowns, type ShowdownId } from './showdown/catalog'
import type { ShowdownGame } from './showdown/types'
import type { Game, Options } from './types'
import { asyncChess, horseRace } from './arcade'
import { validateSettings } from './options'
import { heartAttack } from './arcade/heart'
import { geen } from './arcade/geen'

export { showdowns, showdownIds } from './showdown/catalog'

const catalog = {
  asyncChess,
  heartAttack,
  geen,
  horseRace,
} satisfies Record<string, Game> & Partial<Record<ShowdownId, never>>
export type GameId = keyof typeof catalog
export type MinigameId = GameId | ShowdownId
export const games: Record<string, Game> = catalog
export const minigames: Record<string, Game | ShowdownGame> = { ...games, ...showdowns }

export function validateOptions(options: Options, catalog: Record<string, Game> = games) {
  validateSettings(options, catalog)
}

export async function readOptions() {
  const response = await fetch(import.meta.env.BASE_URL + 'big-orange-heads-options.json', {
    cache: 'no-store',
  })
  if (!response.ok) throw Error('Could not load big-orange-heads-options.json')
  const options: Options = await response.json()
  validateOptions(options)
  return options
}
