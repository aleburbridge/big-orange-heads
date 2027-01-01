import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, validateOptions } from '../src/catalog'
import { offer, wish } from '../src/wishes'
import type { Rarity } from '../src/types'

const player = { id: 'a', name: 'A', iq: 100, hasOrangeHead: false, wishIds: [] }
const card = (rarity: Rarity, id: string) => wish(rarity, id, id, 'text')
const choices = [card('legendary', 'L'), card('rare', 'R1'), card('rare', 'R2'), card('common', 'C')]

it('weights tiers 4:2:1 per slot independently of the number of cards in each tier', () => {
  const first = (tier: number, index = 0) => {
    const rolls = [tier, index]
    return offer(player, choices, 1, () => rolls.shift()!, 0, false).ids[0]
  }
  expect(Array.from({ length: 7 }, (_, i) => first(i / 7))).toEqual(['C', 'C', 'C', 'C', 'R1', 'R1', 'L'])
  expect(first(4 / 7, 0.5)).toBe('R2')
})

it('removes each dealt wish, then reweights only the tiers that are still available', () => {
  const rolls = [0, 0, 2 / 3, 0, 0, 0.5, 0, 0]
  const hand = offer(player, choices, 4, () => rolls.shift()!, 0, false)
  expect(hand.ids).toEqual(['C', 'L', 'R2', 'R1'])
  expect(hand.prompt.items.map((i) => i.rarity)).toEqual(['common', 'legendary', 'rare', 'rare'])
  expect(choices).toHaveLength(4)
})

it('keeps all three tiers in each starting catalog and can still deal five after unique wishes', () => {
  for (const game of Object.values(games))
    for (const twist of game.twists) {
      for (const side of ['genie', 'humans'] as const) {
        const catalog = game.wishes(side, twist.id)
        const starting = catalog.filter((w) => !w.requires)
        expect(new Set(starting.map((w) => w.rarity))).toEqual(new Set(['common', 'rare', 'legendary']))
        const repeatable = starting.filter((w) => !w.unique)
        const hand = offer(player, repeatable, 5, () => 0.99, 0, false)
        expect(new Set(hand.ids).size).toBe(5)
      }
    }
})

it('does not roll rarity or scramble forced heads', () => {
  const random = vi.fn(() => 0)
  const hand = offer(player, [], 3, random, 0.5, true)
  expect(random).not.toHaveBeenCalled()
  expect(hand.prompt.items.map((i) => i.rarity)).toEqual(['head', 'head', 'head'])
})

it('rejects a catalog with an unknown tier', () => {
  const game = games.horseRace
  const invalid = structuredClone(game.wishes('humans'))
  invalid[0].rarity = 'unusual' as Rarity
  expect(() => validateOptions(defaults, { game: { ...game, wishes: () => invalid } })).toThrow(/rarity/)
})
