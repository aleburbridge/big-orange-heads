import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, validateOptions } from '../src/catalog'
import { eligibleWishes, offer, wish } from '../src/wishes'
import type { Rarity } from '../src/types'

const player = { id: 'a', name: 'A', iq: 100, hasOrangeHead: false, wishIds: [] }
const card = (rarity: Rarity, id: string) => wish(rarity, id, ['test'], id, 'text')
const choices = [card('legendary', 'L'), card('rare', 'R1'), card('rare', 'R2'), card('common', 'C')]

it('weights tiers 4:2:1 per slot independently of the number of cards in each tier', () => {
  const first = (tier: number, index = 0) => {
    const rolls = [tier, index]
    return offer(player, choices, 2, 1, () => rolls.shift()!, false).ids[0]
  }
  expect(Array.from({ length: 7 }, (_, i) => first(i / 7))).toEqual(['C', 'C', 'C', 'C', 'R1', 'R1', 'L'])
  expect(first(4 / 7, 0.5)).toBe('R2')
})

it('removes each dealt wish, then reweights only the tiers that are still available', () => {
  const rolls = [0, 0, 2 / 3, 0, 0, 0.5, 0, 0]
  const hand = offer(player, choices, 2, 4, () => rolls.shift()!, false)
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
        const hand = offer(player, repeatable, 2, 5, () => 0.99, false)
        expect(new Set(hand.ids).size).toBe(5)
      }
    }
})

it('does not roll rarity or scramble forced heads', () => {
  const random = vi.fn(() => 0)
  const hand = offer(player, [], 2, 3, random, true)
  expect(random).not.toHaveBeenCalled()
  expect(hand.prompt.items.map((i) => i.rarity)).toEqual(['head', 'head', 'head'])
})

it('rejects a catalog with an unknown tier', () => {
  const game = games.horseRace
  const invalid = structuredClone(game.wishes('humans'))
  invalid[0].rarity = 'unusual' as Rarity
  expect(() => validateOptions(defaults, { game: { ...game, wishes: () => invalid } })).toThrow(/rarity/)
})

const tagged = (id: string, ...tags: string[]) => wish('common', id, tags, id, 'test')

// Sample the midpoint of each slice of a uniform roll, without random sampling noise.
function distribution(catalog: ReturnType<typeof wish>[], wishIds: string[], n = 1000) {
  const counts: Record<string, number> = {}
  for (let i = 0; i < n; i++) {
    const [id] = offer({ ...player, wishIds }, catalog, 2, 1, () => (i + 0.5) / n, false).ids
    counts[id] = (counts[id] ?? 0) + 1
  }
  return counts
}

it('grows influence with every copy and caps at eight', () => {
  const pool = [tagged('beam', 'laser'), ...Array.from({ length: 9 }, (_, i) => tagged(String(i), 'other'))]
  const counts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 20].map((n) => distribution(pool, Array(n).fill('beam')).beam)
  expect(counts).toEqual([100, 120, 170, 220, 285, 350, 387, 423, 460, 460])
})

it('favors the remaining Omega Genie lasers even as owned beam variants leave the pool', () => {
  const catalog = games.heartAttack.wishes('genie')
  const lasers = new Set(catalog.filter((w) => w.tags.includes('laser')).map((w) => w.id))
  const variants = ['sweep', 'prism', 'orbital', 'repeatBeam', 'patience']
  const rates = [0, 1, 5].map((n) => {
    const owner = { ...player, wishIds: variants.slice(0, n) }
    let hits = 0
    // Sample both rolls independently over all seven equally likely rarity outcomes.
    for (let tier = 0; tier < 7; tier++) {
      for (let i = 0; i < 1000; i++) {
        const rolls = [(tier + 0.5) / 7, (i + 0.5) / 1000]
        const [id] = offer(owner, catalog, 2, 1, () => rolls.shift()!, false).ids
        if (lasers.has(id)) hits++
      }
    }
    return hits / 7000
  })
  expect(rates[1]).toBeGreaterThan(rates[0])
  expect(rates[1] - rates[0]).toBeLessThan(0.03)
  expect(rates[2]).toBeGreaterThan(2 * rates[0])
})

it('splits one vote per copy and lets later copies shift the mix at the cap', () => {
  const pool = [
    tagged('laser', 'laser'),
    tagged('iq', 'low-iq'),
    tagged('both', 'laser', 'low-iq'),
    tagged('other', 'other'),
  ]
  // Six laser votes and two IQ votes. The dual match gets half of each guided share.
  const ids = [...Array(4).fill('laser'), ...Array(4).fill('both')]
  expect(distribution(pool, ids)).toEqual({ laser: 300, iq: 200, both: 350, other: 150 })
  expect(distribution(pool, [...ids, ...Array(4).fill('iq')])).toEqual({
    laser: 250,
    iq: 250,
    both: 350,
    other: 150,
  })
})

it('counts owned unique wishes, honors prerequisites and returns unavailable shares to ordinary draws', () => {
  const wings = { ...tagged('wings', 'flight', 'speed'), unique: true }
  const upgrade = { ...tagged('upgrade', 'flight'), requires: { wishes: ['wings'] } }
  const pool = [
    wings,
    upgrade,
    tagged('other', 'throw'),
    { ...tagged('fast', 'speed'), requires: { minHumans: 3 } },
  ]
  expect(distribution(pool, [])).toEqual({ wings: 500, other: 500 })
  expect(distribution(pool, ['wings'], 1800)).toEqual({ upgrade: 910, other: 890 })
})

it('keeps the rarity roll and recomputes matches after each card without extra rolls', () => {
  const owner = { ...player, wishIds: Array(8).fill('beam') }
  const catalog = [
    tagged('other', 'defense'),
    tagged('beam', 'laser'),
    tagged('second', 'laser'),
    card('rare', 'R'),
    card('legendary', 'L'),
  ]
  const rolls = [4 / 7, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  const hand = offer(owner, catalog, 2, 5, () => rolls.shift()!, false)
  expect(hand.ids).toEqual(['R', 'beam', 'second', 'other', 'L'])
  expect(rolls).toHaveLength(0)
  expect(JSON.stringify(hand)).not.toContain('"tags"')
})

it('separates high and low IQ and includes spending wishes in both groups', () => {
  const tags = (id: string, genie = false) =>
    games.heartAttack.wishes(genie ? 'genie' : 'humans').find((w) => w.id === id)!.tags
  expect(tags('beam', true)).toEqual(['laser', 'low-iq'])
  expect(tags('galaxy')).toContain('high-iq')
  expect(tags('galaxy')).not.toContain('low-iq')
  expect(tags('lobotomy')).toContain('low-iq')
  expect(tags('lobotomy')).not.toContain('high-iq')
  for (const id of ['loans', 'coward', 'mind', 'room'])
    expect(tags(id)).toEqual(expect.arrayContaining(['high-iq', 'low-iq']))
})

it('rejects missing, blank and duplicate tags in a catalog', () => {
  const game = games.horseRace
  for (const tags of [[], [''], ['speed', 'speed']]) {
    const invalid = game.wishes('humans').map((w, i) => (i ? w : { ...w, tags }))
    expect(() => validateOptions(defaults, { game: { ...game, wishes: () => invalid } })).toThrow(/tags/)
  }
})

it('offers Brain Food in every twist only to humans who can gain IQ', () => {
  for (const game of Object.values(games)) {
    for (const { id } of game.twists) {
      const cards = (genie: string, head = false) =>
        eligibleWishes(game, { ...player, hasOrangeHead: head }, genie, 2, id).filter(
          (w) => w.id === 'brainFood',
        )
      expect(cards('g')).toMatchObject([{ rarity: 'rare', tags: ['high-iq'] }])
      expect(cards('a')).toEqual([])
      expect(cards('g', true)).toEqual([])
    }
  }
})
