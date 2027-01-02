import type { Options } from '../../types'
import { requireValue } from '../shared'

export type Rules = Options['minigames']['heartAttack']
export const introMs = 1600
export const hz = 60,
  width = 1600,
  floor = 803,
  targetY = 310,
  mouthY = 430,
  runnerRadius = 30
export const eyes = [375, width - 375]
export const ticks = (seconds: number) => Math.round(seconds * hz)
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))

export function validate(options: Options) {
  const c = options.minigames.heartAttack
  function range(min: number, max: number, ...keys: (keyof Rules)[]) {
    for (const key of keys)
      requireValue('heartAttack.' + key, Number.isFinite(c[key]) && c[key] >= min && c[key] <= max)
  }
  range(0, 100, 'initialEnergy')
  range(1, 1e7, 'runnerHealth', 'genieHealth')
  range(0, 1e7, 'healthPerExtraHuman')
  range(1, 1200, 'runSpeed', 'waveSpeed')
  range(1, 220, 'jumpHeight')
  range(1, c.jumpHeight - 1, 'waveHeight')
  range(
    1 / hz,
    30,
    'dashTapSeconds',
    'dashSeconds',
    'gooFlightSeconds',
    'gooSeconds',
    'heatedSeconds',
    'jumpSeconds',
    'reloadSeconds',
    'blastHoldSeconds',
    'blastWarningSeconds',
    'slamWarningSeconds',
  )
  range(0.5, 30, 'burnSeconds')
  range(1, width, 'gooRadius', 'dashDistance')
  range(1, 1000, 'magazine')
  requireValue('heartAttack.magazine', Number.isInteger(c.magazine))
  range(1, hz, 'shotsPerSecond', 'gunShotsPerSecond')
  range(1, 2400, 'bulletSpeed', 'gunSpeed')
  range(
    0.01,
    1e6,
    'gooDamage',
    'burnDamagePerHalfSecond',
    'bulletDamage',
    'gunDamage',
    'waveDamage',
    'slamDamage',
    'blastDamage',
  )
  range(1, 350, 'weakSpotWidth', 'blastWidth', 'slamWidth')
  range(1, 100, 'weakSpotMultiplier', 'boostMultiplier')
  range(1, 99, 'boostBelowPercent', 'heartPercent')
  range(0.1, 100, 'gooCost', 'gunCost', 'slamCost', 'blastCost', 'energyPerSecond')
}
