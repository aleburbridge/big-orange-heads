import { it, expect } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, validateOptions } from '../src/catalog'
import { createPlayer } from '../src/wishes'
import { createBonuses } from '../src/extras'
import { applyResult, penalty } from '../src/roundEffects'
import type { Options } from '../src/types'

it('accepts all six game defaults and reports active feature keys', () => {
  expect(Object.keys(games)).toHaveLength(6)
  expect(() => validateOptions(defaults)).not.toThrow()
  expect(() => validateOptions(defaults, {})).toThrow('wheel')
  const rejects = (key: string, change: (o: Options) => void) => {
    const o = structuredClone(defaults)
    change(o)
    expect(() => validateOptions(o)).toThrow(key)
  }
  rejects('balance.wishCopyPriceGold', (o) => (o.balance.wishCopyPriceGold = 0))
  rejects('balance.wishCopiesPerRound', (o) => (o.balance.wishCopiesPerRound = 1.5))
  rejects('choices.timeoutSeconds', (o) => (o.choices.timeoutSeconds = -1))
  rejects('minigames.punching.resetAccelerationMps2', (o) => (o.minigames.punching.resetAccelerationMps2 = 6))
  rejects('minigames.pachinko.ballsPerPlayer', (o) => (o.minigames.pachinko.ballsPerPlayer = 0))
  rejects('minigames.horseRace.trackUnits', (o) => (o.minigames.horseRace.trackUnits = 1.5))
  rejects('popups.simonSays.responseSeconds', (o) => (o.popups.simonSays.responseSeconds = -1))
  rejects('relics.battleCry.holdMs', (o) => (o.relics.battleCry.holdMs = 8000))
  rejects('testing.tapToScreenP95Ms', (o) => (o.testing.tapToScreenP95Ms = 0))
})

it('tunes a single motion game without moving its neighbors', () => {
  const options = structuredClone(defaults)
  options.minigames.punching.iqLossGrowthPercentPerRound = 20
  const entries = ['phoneThrow', 'punching', 'dontSpill'] as const
  const remaining = entries.map((key) => {
    const player = createPlayer('p', 'Chris', options.startingStats)
    const effect = penalty({ players: [player], roundNumber: 11 }, options.minigames[key])
    applyResult([player], () => {}, effect)
    return player.stats.iq
  })
  expect(remaining).toEqual([86, 82, 94])
})

it('does not accumulate multiple copies of a relic when reacquired', () => {
  const p = createPlayer('p', 'Chris', defaults.startingStats)
  const rewards = createBonuses({
    players: [p],
    options: defaults,
    now: () => 0,
    random: () => 0,
    emit: () => {},
  })
  rewards.acquire(p, 'battleCry')
  rewards.acquire(p, 'battleCry')
  expect(p.relicIds).toEqual(['battleCry'])
  rewards.dispose()
})
