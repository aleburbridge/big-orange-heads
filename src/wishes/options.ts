import type { Options } from '../types'
function check(condition: boolean, key: string, expected: string): asserts condition {
  if (!condition) throw new Error(`${key} must be ${expected}`)
}

export function validateIq(options: Options) {
  const curve = options.iq?.wingdingsPercentByIQ
  check(
    Number.isFinite(curve?.['0']) && curve['0'] > 0 && curve['0'] <= 100,
    'iq.wingdingsPercentByIQ.0',
    'positive and at most 100',
  )
  check(
    Number.isFinite(curve['40']) && curve['40'] > 0 && curve['40'] < curve['0'],
    'iq.wingdingsPercentByIQ.40',
    'positive and below the percentage at 0 IQ',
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
