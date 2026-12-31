import type { Game, Options } from './types'
import { validateWishes } from './wishes/options'
import { validateBonuses } from './extras/validate'

export function validateSettings(options: Options, catalog: Record<string, Game>) {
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
  for (const key of ['iq', 'strength', 'piousness', 'love', 'respect', 'luck', 'gold'] as const) {
    const n = options.startingStats?.[key]
    if (!Number.isSafeInteger(n) || ((key === 'iq' || key === 'gold') && n < 0))
      throw Error('Invalid option startingStats.' + key)
  }
  if ('genieousness' in options.startingStats || 'humanity' in options.startingStats)
    throw Error('Progress meters cannot be starting stats')
  if (!options.minigames) throw Error('Missing minigames')
  for (const game of Object.values(catalog)) {
    if (![1, 3, 5].includes(game.bestOf ?? 3)) throw Error('Invalid bestOf')
    game.validate(options)
  }
  validateWishes(options)
  validateBonuses(options)
}
