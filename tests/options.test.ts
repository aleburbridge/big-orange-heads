import { it, expect } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, validateOptions } from '../src/catalog'
import { createCatalog } from '../src/wishes'
import { createPlayer, rewardStats } from '../src/players'
import { applyResult, penalty } from '../src/roundEffects'
import type { Options } from '../src/types'

it('accepts all nine catalog defaults and reports active feature keys', () => {
  expect(Object.keys(games)).toHaveLength(9)
  expect(games).not.toHaveProperty('pachinko')
  expect(Object.keys(defaults.minigames).sort()).toEqual(Object.keys(games).sort())
  expect(() => validateOptions(defaults)).not.toThrow()
  expect(() => validateOptions(defaults, {})).toThrow('wheel')
  const rejects = (key: string, change: (o: Options) => void) => {
    const o = structuredClone(defaults)
    change(o)
    expect(() => validateOptions(o)).toThrow(key)
  }
  rejects('wheel.disabled', (o) => o.wheel.disabled.push('unknown'))
  rejects('No minigames available for wheel', (o) => (o.wheel.disabled = Object.keys(games)))
  rejects('balance.dragonPriceGold', (o) => (o.balance.dragonPriceGold = 0))
  rejects('startingStats.gold', (o) => (o.startingStats.gold = -1))
  rejects('templeRun.blocksPerSecond', (o) => (o.minigames.templeRun.blocksPerSecond = 4))
  rejects('templeRun.extraSpeedPerHuman', (o) => (o.minigames.templeRun.extraSpeedPerHuman = 1))
  rejects('templeRun.pickupRangePerStrength', (o) => (o.minigames.templeRun.pickupRangePerStrength = -1))
  rejects('templeRun.speedPerLevel', (o) => (o.minigames.templeRun.speedPerLevel = NaN))
  rejects('templeRun.speedPerLevel', (o) => (o.minigames.templeRun.speedPerLevel = 0.24))
  rejects('penguins.reloadSeconds', (o) => (o.minigames.penguins.reloadSeconds = 0))
  rejects('penguins.durationSeconds', (o) => (o.minigames.penguins.durationSeconds = Infinity))
  rejects(
    'penguins.knockbackPercentPerStrength',
    (o) => (o.minigames.penguins.knockbackPercentPerStrength = -1),
  )
  rejects('thingThing.contactSeconds', (o) => (o.minigames.thingThing.contactSeconds = 0))
  rejects('heartAttack.magazine', (o) => (o.minigames.heartAttack.magazine = 1.5))
  rejects('heartAttack.gunCost', (o) => (o.minigames.heartAttack.gunCost = 101))
  rejects('heartAttack.boostBelowPercent', (o) => (o.minigames.heartAttack.boostBelowPercent = 0))
  rejects(
    'heartAttack.waveHeight',
    (o) => (o.minigames.heartAttack.waveHeight = o.minigames.heartAttack.jumpHeight),
  )
  rejects('startingStats.iq', (o) => (o.startingStats.iq = -1))
  rejects('startingStats.strength', (o) => (o.startingStats.strength = 0.5))
  for (const key of ['strenght', 'genieousness', 'humanity'])
    rejects('startingStats.' + key, (o) => Object.assign(o.startingStats, { [key]: 1 }))
  rejects('choices.timeoutSeconds', (o) => (o.choices.timeoutSeconds = -1))
  rejects('minigames.punching.resetAccelerationMps2', (o) => (o.minigames.punching.resetAccelerationMps2 = 6))
  rejects('minigames.horseRace.strideMs', (o) => (o.minigames.horseRace.strideMs = 0))
  rejects('minigames.horseRace.trackUnits', (o) => (o.minigames.horseRace.trackUnits = 1.5))
  rejects('popups.simonSays.responseSeconds', (o) => (o.popups.simonSays.responseSeconds = -1))
  rejects('testing.tapToScreenP95Ms', (o) => (o.testing.tapToScreenP95Ms = 0))
})

it('matches the playtest wish catalog and personal reward pool to their settings', () => {
  const catalog = createCatalog(defaults.wishes)
  expect(catalog.map((card) => card.id).sort()).toEqual(Object.keys(defaults.wishes).sort())
  const player = createPlayer('p', 'Chris', defaults.startingStats)
  expect(rewardStats(player).sort()).toEqual(Object.keys(defaults.startingStats).sort())
})

it('keeps short wheel labels with the games and suppresses disabled Ready advantages', () => {
  const options = structuredClone(defaults)
  const { phoneThrow, punching, dontSpill } = options.minigames
  expect(games.asyncChess.wheelLabel).toBe('Chess')
  expect(games.phoneThrow.wheelLabel).toBe('Throw')
  expect(games.horseRace.readyCue?.(options)).toBeUndefined()
  expect(games.horseRace.wheelLabel).toBe('Ponies')
  expect(games.horseRace.title).toBe('Playing the Ponies')
  const motion = [games.phoneThrow, games.punching, games.dontSpill]
  for (const game of motion) expect(game.readyCue?.(options)).toBeTruthy()
  phoneThrow.genieBoostPercentPerHuman = 0
  punching.genieAssistPercentPerHuman = 0
  dontSpill.genieDegreesPerHuman = 0
  for (const game of motion) expect(game.readyCue?.(options)).toBeUndefined()
  punching.genieAssistPercentPerHuman = 5
  punching.maxAssistPercent = 0
  expect(games.punching.readyCue?.(options)).toBeUndefined()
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
