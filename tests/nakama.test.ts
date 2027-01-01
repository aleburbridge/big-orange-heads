import { it, expect } from 'vitest'
import { games } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, validateGameState, type GameState } from '../src/gameState'
import { Progression } from '../src/progression'

function setup() {
  let now = 0
  const deps = { games, id: 'test', random: () => 0, now: () => now, stopRound() {} }
  const start = createGame(
    ['g', 'a', 'b', 'c'].map((id) => ({ id, name: id })),
    defaults,
    deps,
  )
  if (!('offers' in start)) throw Error()
  const { phase, offers, ...base } = start
  const state: GameState = { ...base, phase: 'ready', game: 'heartAttack', twist: 'classic', until: 0 }
  state.players[1].hasOrangeHead = true
  state.players[1].iq = 0
  const p = new Progression(state, deps)
  for (const seat of p.players) p.markReady(seat.id)
  p.begin()
  p.finish('humans', 'ok')
  const o = p.offers[1]
  o.ids[0] = 'nakama'
  return {
    p,
    o,
    deps,
    expire: () => {
      now = p.until
      p.tick()
    },
  }
}
it('restores a two-wish pick while choosing a teammate and rejects stale submissions', () => {
  const { p, o, deps } = setup()
  const key = o.prompt.id
  expect(p.choose('a', key, [0, 1], true)).toBe(true)
  expect(o.prompt.items.map((i) => i.name)).toEqual(['b', 'c'])
  expect(p.choose('a', key, [0], true)).toBe(false)
  const saved = p.checkpoint([])
  validateGameState(saved, games)
  const next = new Progression(saved, deps)
  for (const offer of next.offers)
    next.choose(offer.playerId, offer.prompt.id, [offer.playerId === 'a' ? 1 : 0], true)
  expect(next.players[1]).toMatchObject({ nakama: 'c', wishIds: ['nakama', o.ids[1]] })
  validateGameState(next.checkpoint([]), games)
  next.players[1].nakama = 'g'
  expect(() => validateGameState(next.checkpoint([]), games)).toThrow(/nakama/)
})
it('times out either prompt without changing the deadline or duplicating the wish', () => {
  for (const confirm of [true, false]) {
    const { p, o, expire } = setup()
    const end = p.until
    p.choose('a', o.prompt.id, [0, 1], confirm)
    expect(p.until).toBe(end)
    expire()
    expect(p.players[1]).toMatchObject({ nakama: 'b', wishIds: ['nakama', o.ids[1]] })
  }
})
