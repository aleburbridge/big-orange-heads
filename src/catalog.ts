import type { Game, Options } from './types'
import { asyncChess, pachinko, horseRace } from './arcade'
import { phoneThrow, punching, dontSpill } from './motion'
import { validateWishes } from './wishes'
import { validateBonuses } from './extras'

export const games: Record<string, Game> = {
  asyncChess,
  pachinko,
  phoneThrow,
  horseRace,
  dontSpill,
  punching,
}

export function validateOptions(options: Options, catalog: Record<string, Game> = games) {
  if (!options || typeof options !== 'object') throw Error('Expected a settings object')
  if (!Object.keys(catalog).length) throw Error('No minigames available for wheel')
  const positive = (key: string, n: number, integer = false) => {
    if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isSafeInteger(n)))
      throw Error('Invalid option ' + key)
  }
  positive('wheel.spinSeconds', options.wheel?.spinSeconds)
  positive('choices.timeoutSeconds', options.choices?.timeoutSeconds)
  positive('choices.relicOfferSize', options.choices?.relicOfferSize, true)
  positive('testing.applicationRttTargetMs', options.testing?.applicationRttTargetMs)
  positive('testing.tapToScreenMedianMs', options.testing?.tapToScreenMedianMs)
  positive('testing.tapToScreenP95Ms', options.testing?.tapToScreenP95Ms)
  for (const key of [
    'genieousness',
    'iq',
    'strength',
    'piousness',
    'love',
    'respect',
    'luck',
    'gold',
  ] as const) {
    const n = options.startingStats?.[key]
    if (!Number.isSafeInteger(n) || ((key === 'iq' || key === 'gold') && n < 0))
      throw Error('Invalid option startingStats.' + key)
  }
  if (!options.minigames) throw Error('Missing minigames')
  for (const game of Object.values(catalog)) game.validate(options)
  validateWishes(options)
  validateBonuses(options)
}

export async function readOptions() {
  const response = await fetch('/big-orange-heads-options.json', { cache: 'no-store' })
  if (!response.ok) throw Error('Could not load big-orange-heads-options.json')
  const options: Options = await response.json()
  validateOptions(options)
  return options
}
