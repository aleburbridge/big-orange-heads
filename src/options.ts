import type { Game, Options } from './types'
import { validateWishes } from './wishes/options'
import { validateBonuses } from './extras/validate'
import { validateStartingStats } from './players'

export function wheelIds(catalog: Record<string, Game>, wheel: Options['wheel']) {
  const ids = Object.keys(catalog).filter((id) => !wheel.disabled.includes(id))
  if (!ids.length) throw Error('No minigames available for wheel')
  return ids
}

export function validateSettings(options: Options, catalog: Record<string, Game>) {
  if (!options || typeof options !== 'object') throw Error('Expected a settings object')
  const positive = (key: string, n: number, integer = false) => {
    if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isSafeInteger(n)))
      throw Error('Invalid option ' + key)
  }
  positive('wheel.spinSeconds', options.wheel?.spinSeconds)
  positive('choices.timeoutSeconds', options.choices?.timeoutSeconds)
  positive('testing.applicationRttTargetMs', options.testing?.applicationRttTargetMs)
  positive('testing.tapToScreenMedianMs', options.testing?.tapToScreenMedianMs)
  positive('testing.tapToScreenP95Ms', options.testing?.tapToScreenP95Ms)
  validateStartingStats(options.startingStats)
  if (!options.minigames) throw Error('Missing minigames')
  const { disabled } = options.wheel
  if (
    !Array.isArray(disabled) ||
    disabled.some((id) => typeof id !== 'string' || !Object.hasOwn(options.minigames, id))
  )
    throw Error('Invalid option wheel.disabled')
  wheelIds(catalog, options.wheel)
  for (const game of Object.values(catalog)) {
    if (![1, 3, 5].includes(game.bestOf ?? 3)) throw Error('Invalid bestOf')
    game.validate(options)
  }
  validateWishes(options)
  validateBonuses(options)
}
