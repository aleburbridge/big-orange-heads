import { expect, it } from 'vitest'
import { games, validateOptions } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { wingdingsChance } from '../src/wishes/options'
import { displayWish, symbols, eligibleWishes, offer } from '../src/wishes'

it('offers five regular games with at least five repeatable wishes and only the applicable IQ penalties', () => {
  validateOptions(defaults)
  expect(Object.keys(games).sort()).toEqual(['asyncChess', 'geen', 'heartAttack', 'horseRace', 'penguins'])
  for (const game of Object.values(games)) {
    expect(game.twists.length).toBeGreaterThan(1)
    expect(game.wishes('genie').some((w) => w.extraIqLoss === 5)).toBe(game !== games.horseRace)
    expect(game.wishes('humans').every((w) => !w.extraIqLoss)).toBe(true)
  }
  expect(() => validateOptions(defaults, { broken: { ...games.horseRace, wishes: () => [] } })).toThrow(
    /five/,
  )
})
it('keeps Omega Genie damage wishes repeatable and retires fixed upgrades after the first pick', () => {
  const game = games.heartAttack
  expect(game.title).toBe('Omega Genie')
  for (const side of ['genie', 'humans'] as const) {
    const wishIds = game.wishes(side).map((w) => w.id)
    expect(wishIds).not.toContain('power')
    const player = { id: side, name: 'Pip', iq: 100, hasOrangeHead: false, wishIds }
    const next = eligibleWishes(game, player, 'genie', 3).map((w) => w.id)
    const unique =
      side === 'genie' ? ['goo', 'efficient', 'rhythm', 'reserves', 'pierce'] : ['dash', 'helium']
    for (const id of unique) {
      expect(wishIds).toContain(id)
      expect(next).not.toContain(id)
    }
    expect(next).toEqual(
      expect.arrayContaining(side === 'genie' ? ['beam', 'heated'] : ['stone', 'dumb', 'air', 'warmth']),
    )
    expect(next.length).toBeGreaterThanOrEqual(5)
  }
})
it('requires the room size and every prerequisite before offering an upgrade', () => {
  const base = games.horseRace.wishes('humans')
  const upgrade = {
    id: 'extra',
    name: 'Extra',
    text: 'Upgrade',
    unique: true,
    requires: { minHumans: 3, wishes: [base[0].id, base[1].id] },
  }
  const game = { ...games.horseRace, wishes: () => [...base, upgrade] }
  const player = { id: 'a', name: 'A', iq: 100, hasOrangeHead: false, wishIds: [base[0].id] }
  const offered = (n: number) => eligibleWishes(game, player, 'g', n).includes(upgrade)
  expect(offered(3)).toBe(false)
  player.wishIds.push(base[1].id)
  expect(offered(2)).toBe(false)
  expect(offered(3)).toBe(true)
  player.wishIds.push('extra')
  expect(offered(3)).toBe(false)
  validateOptions(defaults, { game })
  upgrade.requires.wishes.push('missing')
  expect(() => validateOptions(defaults, { game })).toThrow(/prerequisite/)
  game.wishes = () => [...base.slice(1), { ...upgrade, unique: false }]
  expect(() => validateOptions(defaults, { game })).toThrow(/five/)
})
it('checks the tuning used by the host', () => {
  for (const key of ['start', 'loss'] as const)
    expect(() => validateOptions({ ...defaults, iq: { ...defaults.iq, [key]: 0 } })).toThrow(key)
  for (const key of ['dashSeconds', 'burnSeconds', 'gooCost'] as const) {
    const bad = structuredClone(defaults)
    bad.minigames.heartAttack[key] = 0
    expect(() => validateOptions(bad)).toThrow(key)
  }
  for (const [iq, percent] of [
    [0, 101],
    [40, 50],
    [70, 10],
  ] as const) {
    const copy = structuredClone(defaults)
    copy.iq.wingdingsPercentByIQ[iq] = percent
    expect(() => validateOptions(copy)).toThrow(`iq.wingdingsPercentByIQ.${iq}`)
  }
})
it('keeps the original Wingdings settings valid for older checkpoints', () => {
  const saved = structuredClone(defaults)
  saved.iq.wingdingsPercentByIQ = { 0: 100, 40: 20, 70: 5 }
  validateOptions(saved)
  expect(wingdingsChance(saved.iq, 0)).toBe(1)
})
it('halves the Wingdings chance across both logarithmic intervals', () => {
  for (const [iq, chance] of [
    [0, 0.5],
    [20, 0.18126147],
    [40, 0.1],
    [55, 0.05732066],
    [70, 0.025],
    [71, 0],
    [105, 0],
  ])
    expect(wingdingsChance(defaults.iq, iq)).toBeCloseTo(chance, 7)
})
it('rolls independently for each non-space character even at zero IQ', () => {
  const chance = wingdingsChance(defaults.iq, 0)
  const rolls = [0.49, 0.5, 0.1]
  expect(displayWish({ id: 'id', name: 'a b', text: 'c' }, chance, () => rolls.shift()!)).toEqual({
    name: symbols('a') + ' b',
    text: symbols('c'),
    wingdings: true,
  })
})

it('skips owned one-offs and leaves other options available on every later deal', () => {
  const base = games.horseRace
  const game = {
    ...base,
    wishes: () => [
      ...base.wishes('humans'),
      { id: 'extra', name: 'Extra', text: 'One per player', unique: true },
    ],
  }
  validateOptions(defaults, { game })
  const player = { id: 'a', name: 'A', iq: 100, hasOrangeHead: false, wishIds: ['extra', 'speed'] }
  const eligible = eligibleWishes(game, player, 'g', 3).map((w) => w.id)
  expect(eligible).toHaveLength(5)
  expect(eligible).toContain('speed')
  expect(eligible).not.toContain('extra')
})

it('deals Banana Boost as an ordinary wish for both sides and keeps forced heads intact', () => {
  const p = { id: 'a', name: 'A', iq: 100, hasOrangeHead: false, wishIds: [] }
  for (const side of ['genie', 'humans'] as const)
    for (const size of [3, 5]) {
      const choices = games.horseRace.wishes(side)
      expect(choices.map((c) => c.id)).toEqual([
        side === 'genie' ? 'shock' : 'jump',
        'speed',
        'banana',
        'nitro',
        'peel',
      ])
      expect(choices.some((w) => w.rare)).toBe(false)
      for (const roll of [0, 0.5, 0.99]) {
        const ids = offer(p, choices, size, () => roll, 0, false).ids
        expect(new Set(ids).size).toBe(size)
        if (size === 5 || roll === 0.5) expect(ids).toContain('banana')
      }
      expect(
        offer(
          p,
          choices,
          size,
          () => {
            throw Error('unexpected draw')
          },
          0,
          true,
        ).ids,
      ).toEqual(Array(size).fill('head'))
    }
})
