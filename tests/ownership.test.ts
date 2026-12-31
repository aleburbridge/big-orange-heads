import { expect, it } from 'vitest'
import { midgame } from '../src/demo/midgame'
import defaults from '../spec/big-orange-heads-options.json'
import { restorePlayer } from '../src/players'
import { createBus } from '../src/events'
import { createCatalog, createWishes } from '../src/wishes'
import { createDeck } from '../src/wishes/deck'
import { createBonuses } from '../src/extras/host'
import { startChallenge } from '../src/extras/challenges'

const random = () => 0

it('deals and releases copies without consuming a saved deck', () => {
  const { options, wishes, players } = midgame(defaults)
  const before = structuredClone(wishes.deck)
  const deck = createDeck(
    options.deck,
    createCatalog(options.wishes),
    players.length - 1,
    random,
    wishes.deck,
  )
  deck.release(deck.deal())
  deck.insert('leftmostWish')
  expect(wishes.deck).toEqual(before)
})

it('can restore the same wish listeners and pending hands after disposal', () => {
  const state = midgame(defaults)
  const players = state.players.map(restorePlayer)
  const initial = createWishes(state.options, players, createBus(), random, state.wishes)
  initial.offer(players[0], 'humans')
  const saved = initial.checkpoint()
  initial.dispose()
  const before = structuredClone(saved)
  for (let pass = 0; pass < 2; pass++) {
    const bus = createBus()
    const wishes = createWishes(state.options, state.players.map(restorePlayer), bus, random, saved)
    expect(wishes.checkpoint()).toEqual(before)
    bus.emit('relic.completed', { playerId: players[0].id })
    wishes.dispose()
    expect(saved).toEqual(before)
  }
})

it('leaves a restored boost and challenge untouched when play advances', () => {
  const state = midgame(defaults)
  const players = state.players.map(restorePlayer)
  const { options, bonuses } = state
  const owner = players[0]
  owner.stats.strength += options.relics.battleCry.strengthBonus
  bonuses.boosts = [[owner.id, [500]]]
  const challenge = startChallenge('bopIt', options.popups, 0, random)
  if (challenge.kind !== 'bopIt') throw Error('expected Bop It')
  bonuses.serial = 1
  bonuses.popup = { owner: owner.id, offer: { id: 1, kind: 'bopIt', until: 5000, challenge } }
  const before = structuredClone(bonuses)
  const live = createBonuses(
    { options, players, genie: () => state.genie, random, emit: () => {}, now: () => 500 },
    bonuses,
  )
  live.input(owner, { op: 'answer', id: 1, step: 0, value: challenge.actions[0] })
  live.tick(false)
  expect(live.checkpoint().boosts).toEqual([])
  expect(live.checkpoint().popup?.offer).toMatchObject({ challenge: { step: 1 } })
  live.dispose()
  expect(bonuses).toEqual(before)
})
