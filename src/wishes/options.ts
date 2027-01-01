import type { Options } from '../types'
import type { Rarity } from './catalog'

export const tiers: Rarity[] = ['common', 'uncommon', 'rare', 'legendary']

type WishFields = { [K in keyof Options['wishes']]: (keyof Options['wishes'][K])[] }
const fields: WishFields = {
  leftmostWish: ['iq'],
  middleManagement: ['gold'],
  illHaveWhatTheyreHaving: ['respect'],
  fluentInWingdings: [],
  freshlySqueezed: ['gold'],
  severancePay: ['gold', 'luck'],
  theComebackKid: ['strength'],
  iVotedForTheOtherOne: [],
  thoughtsAndPrayers: ['lossesRequired', 'piousness'],
  myNakama: ['strength', 'strengthPerIqLoss'],
}

function check(condition: boolean, key: string, expected: string): asserts condition {
  if (!condition) throw new Error(`${key} must be ${expected}`)
}

export function validateWishes(options: Options) {
  const curve = options.iq?.wingdingsPercentByIQ
  check(curve?.['0'] === 100, 'iq.wingdingsPercentByIQ.0', '100')
  check(
    Number.isFinite(curve['40']) && curve['40'] > 0 && curve['40'] < 100,
    'iq.wingdingsPercentByIQ.40',
    'between 0 and 100, exclusive',
  )
  check(
    Number.isFinite(curve['70']) && curve['70'] > 0 && curve['70'] < curve['40'],
    'iq.wingdingsPercentByIQ.70',
    'positive and below the percentage at 40 IQ',
  )
  for (const key of Object.keys(curve)) {
    check(['0', '40', '70'].includes(key), 'iq.wingdingsPercentByIQ.' + key, 'an anchor at 0, 40 or 70 IQ')
  }
  const scale = options.iq.lowIqLogScale
  check(Number.isFinite(scale) && scale > 0, 'iq.lowIqLogScale', 'a positive number')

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
      if (key === 'lossesRequired' || id === 'myNakama') {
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

export function wingdingsChance(settings: Options['iq'], iq: number): number {
  const { wingdingsPercentByIQ: curve, lowIqLogScale: scale } = settings
  if (iq > 70) return 0
  if (iq <= 0) return curve['0'] / 100

  if (iq < 40) {
    const readableShare = Math.log1p(scale * (iq / 40)) / Math.log1p(scale)
    return (curve['0'] - (curve['0'] - curve['40']) * readableShare) / 100
  }
  const progress = Math.log(70 / iq) / Math.log(70 / 40)
  return (curve['70'] + (curve['40'] - curve['70']) * progress) / 100
}
