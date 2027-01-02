import { showdowns } from './showdown/catalog'
import type { Game, Options } from './types'
import { brainFood, isRarity } from './wishes'

// Preserve the first error reported by existing rooms when several settings are invalid.
const showdownValidationOrder = Object.values(showdowns).reverse()

export function validateSettings(options: Options, catalog: Record<string, Game>) {
  if (!options || typeof options !== 'object') throw Error('Expected a settings object')
  const positive = (key: string, n: number, integer = false) => {
    if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isSafeInteger(n)))
      throw Error('Invalid option ' + key)
  }
  positive('iq.start', options.iq?.start, true)
  positive('iq.loss', options.iq?.loss, true)
  positive('choices.timeoutSeconds', options.choices?.timeoutSeconds)
  positive('testing.applicationRttTargetMs', options.testing?.applicationRttTargetMs)
  positive('testing.tapToScreenMedianMs', options.testing?.tapToScreenMedianMs)
  positive('testing.tapToScreenP95Ms', options.testing?.tapToScreenP95Ms)
  if (!options.minigames || !Object.keys(catalog).length) throw Error('Missing minigames')
  for (const game of showdownValidationOrder) game.validate?.(options)
  for (const game of Object.values(catalog)) {
    const distinct = (items: readonly { id: string }[]) =>
      new Set(items.map((i) => i.id)).size === items.length && items.every((i) => i.id)
    if (!game.twists.length || !distinct(game.twists)) throw Error('Invalid twists for ' + game.title)
    for (const twist of game.twists)
      for (const side of ['humans', 'genie'] as const) {
        const wishes = game.wishes(side, twist.id)
        if (
          wishes.some((w) => w.id === 'head' || w.id === brainFood.id) ||
          !distinct(wishes) ||
          wishes.filter((w) => !w.unique && !w.requires).length < 5
        )
          throw Error('Need five repeatable wishes for ' + game.title)
        for (const w of wishes) {
          if (!isRarity(w.rarity)) throw Error('Invalid rarity for ' + w.id)
          if (
            !Array.isArray(w.tags) ||
            !w.tags.length ||
            new Set(w.tags).size !== w.tags.length ||
            w.tags.some((tag) => typeof tag !== 'string' || !/^[a-z]+(?:-[a-z]+)*$/.test(tag))
          )
            throw Error('Invalid wish tags for ' + w.id)
          const { minHumans, wishes: required = [], anyWish } = w.requires ?? {}
          if (minHumans !== undefined) positive(w.id + '.minHumans', minHumans, true)
          if (
            anyWish?.length === 0 ||
            [...required, ...(anyWish ?? [])].some(
              (id) => id === w.id || !wishes.some((other) => other.id === id),
            )
          )
            throw Error('Invalid prerequisite for ' + w.id)
        }
      }
    game.validate(options)
  }
}
