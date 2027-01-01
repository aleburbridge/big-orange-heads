import type { Game, Options } from './types'
import { asyncChess, horseRace } from './arcade'
import { phoneThrow, punching, dontSpill } from './motion'
import { validateSettings } from './options'
import { templeRun } from './arcade/temple'
import { thingThing } from './arcade/thing'
import { heartAttack } from './arcade/heart'
import { penguins } from './arcade/penguins'

const catalog = {
  asyncChess,
  phoneThrow,
  thingThing,
  heartAttack,
  penguins,
  horseRace,
  dontSpill,
  punching,
  templeRun,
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
