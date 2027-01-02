import { expect, it } from 'vitest'
import { games, validateOptions } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { displayWish, symbols, eligibleWishes } from '../src/wishes'

it('validates room tuning, ready cues and wish prerequisites', () => {
  const base = games.horseRace.wishes('humans')
  const upgrade = {
    id: 'extra',
    tags: ['upgrade'],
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

  for (const anyWish of [[], ['extra'], [base[0].id, 'missing']]) {
    const extra = { ...base[0], id: 'extra', requires: { anyWish } }
    const game = { ...games.horseRace, wishes: () => [...base, extra] }
    expect(() => validateOptions(defaults, { game })).toThrow(/prerequisite/)
  }

  validateOptions(defaults)
  expect(games.penguins).toBeUndefined()
  const invalid = structuredClone(defaults)
  invalid.minigames.templeRun.blocksPerSecond = 0
  invalid.minigames.penguins.durationSeconds = 0
  expect(() => validateOptions(invalid)).toThrow('templeRun.blocksPerSecond')
  for (const key of ['durationSeconds', 'reloadSeconds'] as const) {
    const bad = structuredClone(defaults)
    bad.minigames.penguins[key] = 0
    expect(() => validateOptions(bad)).toThrow('penguins.' + key)
  }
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
})

it('converts one in five non-space characters across the name and description only with a head', () => {
  const card = { id: 'id', tags: ['test'], rarity: 'legendary' as const, name: 'ab c', text: 'de fg hij' }
  expect(displayWish(card, false)).toMatchObject({ name: card.name, text: card.text, wingdings: false })
  expect(displayWish(card, true)).toEqual({
    rarity: 'legendary',
    name: 'ab ' + symbols('c'),
    text: 'de fg ' + symbols('h') + 'ij',
    wingdings: true,
  })
})
