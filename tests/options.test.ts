import { expect, it } from 'vitest'
import { games, validateOptions } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { wingdingsChance } from '../src/wishes/options'
import { displayWish, symbols, eligibleWishes } from '../src/wishes'

it('requires the room size and every prerequisite before offering an upgrade', () => {
  const base = games.horseRace.wishes('humans')
  const upgrade = {
    id: 'extra',
    rarity: 'rare' as const,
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
it('rejects empty, unknown or self-referencing wish alternatives', () => {
  const base = games.horseRace.wishes('humans')
  for (const anyWish of [[], ['extra'], [base[0].id, 'missing']]) {
    const extra = { ...base[0], id: 'extra', requires: { anyWish } }
    const game = { ...games.horseRace, wishes: () => [...base, extra] }
    expect(() => validateOptions(defaults, { game })).toThrow(/prerequisite/)
  }
})

it('validates host tuning and game-specific ready cues', () => {
  validateOptions(defaults)
  expect(games.penguins.readyCue!(defaults, 3)).toEqual(games.penguins.readyCue!(defaults, 8))
  expect(games.heartAttack.readyCue!(defaults, 8)).toContain('HP')
  expect(games.heartAttack.readyCue!(defaults, 8)).not.toContain('×')
  expect(games.asyncChess.readyCue!(defaults, 8)).toContain('Black')
  for (const goals of [
    [],
    [1, 2, 3, 4, 5],
    [0, 1, 2, 3, 4, 5],
    [1, 1, 2, 3, 4, 5],
    [1, 2, 3, 4.1, 5, 6],
    [1, 2, 3, 4, 5, 25],
  ]) {
    const bad = structuredClone(defaults)
    bad.minigames.geen.berryGoals = goals
    expect(() => validateOptions(bad)).toThrow('geen.berryGoals')
  }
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

it('rolls independently for each non-space character even at zero IQ', () => {
  const chance = wingdingsChance(defaults.iq, 0)
  const rolls = [0.49, 0.5, 0.1]
  expect(
    displayWish({ id: 'id', rarity: 'legendary', name: 'a b', text: 'c' }, chance, () => rolls.shift()!),
  ).toEqual({
    rarity: 'legendary',
    name: symbols('a') + ' b',
    text: symbols('c'),
    wingdings: true,
  })
})
