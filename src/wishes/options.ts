import type { Options, Stat } from '../types'
import type { Rarity } from './catalog'

export const tiers: Rarity[] = ['common', 'uncommon', 'rare', 'legendary']
const stats: Stat[] = ['genieousness', 'iq', 'strength', 'piousness', 'love', 'respect', 'luck', 'gold']

type WishFields = { [K in keyof Options['wishes']]: (keyof Options['wishes'][K])[] }
const fields: WishFields = {
  leftmostWish: ['iq'],
  middleManagement: ['gold'],
  illHaveWhatTheyreHaving: ['respect'],
  fluentInWingdings: ['genieousness'],
  freshlySqueezed: ['gold'],
  severancePay: ['gold', 'luck'],
  theComebackKid: ['strength'],
  iVotedForTheOtherOne: ['genieousness'],
  sweptUnderTheRug: ['luck'],
  suddenWealth: ['gold'],
  thoughtsAndPrayers: ['lossesRequired', 'piousness'],
  employeeOfTheMonth: ['tasksRequired', 'genieousness'],
  myNakama: ['strength', 'strengthPerIqLoss'],
}

function check(condition: boolean, key: string, expected: string) {
  if (!condition) throw new Error(`${key} must be ${expected}`)
}

export function validateWishes(options: Options) {
  for (const stat of stats) {
    const value = options.startingStats?.[stat]
    const key = 'startingStats.' + stat
    check(Number.isFinite(value), key, 'a number')
    if (stat === 'iq' || stat === 'gold') check(value >= 0, key, 'nonnegative')
  }

  const { wishCopyPriceGold: price, wishCopiesPerRound: limit } = options.balance ?? {}
  check(Number.isSafeInteger(price) && price > 0, 'balance.wishCopyPriceGold', 'a positive integer')
  check(Number.isSafeInteger(limit) && limit >= 0, 'balance.wishCopiesPerRound', 'a nonnegative integer')
  const curve = options.iq?.wingdingsPercentByIQ
  check(curve?.['0'] === 100, 'iq.wingdingsPercentByIQ.0', '100')
  const seen = new Set<number>()
  for (const [label, chance] of Object.entries(curve)) {
    const iq = Number(label)
    const key = 'iq.wingdingsPercentByIQ.' + label
    check(!!label.trim() && Number.isFinite(iq) && iq >= 0 && !seen.has(iq), key, 'a unique, nonnegative IQ')
    seen.add(iq)
    check(Number.isFinite(chance) && chance >= 0 && chance <= 100, key, 'a percentage from 0 to 100')
  }

  const deck = options.deck
  for (const key of [
    'startingCommonCopies',
    'randomAdditions',
    'humanOfferSize',
    'genieOfferSize',
  ] as const) {
    const minimum = key === 'humanOfferSize' ? 2 : key === 'genieOfferSize' ? 1 : 0
    check(Number.isSafeInteger(deck?.[key]) && deck[key] >= minimum, 'deck.' + key, 'an integer ≥ ' + minimum)
  }
  for (const tier of tiers) {
    const weight = deck.rarityWeights?.[tier]
    check(Number.isFinite(weight) && weight >= 0, 'deck.rarityWeights.' + tier, 'a nonnegative weight')
  }

  let commons = 0
  let available = 0
  let extras = 0
  let uniqueExtras = 0
  for (const id of Object.keys(fields) as (keyof WishFields)[]) {
    const wish = options.wishes?.[id]
    const prefix = 'wishes.' + id + '.'
    check(tiers.includes(wish?.rarity as Rarity), prefix + 'rarity', 'a known rarity')
    for (const key of fields[id]) {
      const value = (wish as Record<string, number | string>)[key]
      if (key === 'tasksRequired' || key === 'lossesRequired' || id === 'myNakama') {
        check(
          typeof value === 'number' && Number.isSafeInteger(value) && value > 0,
          prefix + key,
          'a positive integer',
        )
      } else {
        check(
          typeof value === 'number' && Number.isFinite(value) && value >= 0,
          prefix + key,
          'a nonnegative reward',
        )
      }
    }
    if (id === 'myNakama') check(wish.rarity === 'legendary', prefix + 'rarity', 'legendary')
    if (wish.rarity === 'common') commons++
    if (deck.rarityWeights[wish.rarity as Rarity] > 0) {
      if (wish.rarity === 'legendary') {
        uniqueExtras++
        continue
      }
      available++
      if (wish.rarity !== 'common') extras++
    }
  }
  check(commons > 0, 'wishes', 'configured with at least one common')
  check(deck.startingCommonCopies >= commons, 'deck.startingCommonCopies', 'at least ' + commons)
  check(
    deck.randomAdditions <= uniqueExtras || extras > 0,
    'deck.rarityWeights',
    'positive for enough non-common cards',
  )
  check(
    deck.genieOfferSize <= available,
    'deck.genieOfferSize',
    'at most ' + available + ' repeatable eligible designs',
  )
}

export function wingdingsChance(curve: Record<string, number>, iq: number): number {
  const points = Object.entries(curve)
    .map(([key, percent]) => [Number(key), percent])
    .sort((a, b) => a[0] - b[0])
  let [left, chance] = points[0]
  if (iq <= left) return chance / 100
  for (const [right, next] of points.slice(1)) {
    if (iq <= right) return (chance + ((next - chance) * (iq - left)) / (right - left)) / 100
    left = right
    chance = next
  }
  return chance / 100
}
