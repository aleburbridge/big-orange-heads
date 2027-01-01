import type { Game, Options } from './types'
import { asyncChess, horseRace } from './arcade'
import { validateSettings } from './options'
import { heartAttack } from './arcade/heart'
import { penguins } from './arcade/penguins'
import { geen } from './arcade/geen'

const catalog = {
  asyncChess,
  heartAttack,
  penguins,
  geen,
  horseRace,
}
export type GameId = keyof typeof catalog
export const games: Record<string, Game> = catalog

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
