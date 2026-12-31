import { it, expect, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, validateGameState, type GameState } from '../src/gameState'
import { Progression } from '../src/progression'
import { games } from '../src/catalog'
const roster = ['old', 'new', 'ally', 'other'].map((id) => ({ id, name: id }))
function setup() {
  let now = 0
  const deps = { games, id: 'host', now: () => now, random: () => 0, stopRound: vi.fn() }
  const state = createGame(roster, defaults, deps)
  state.game = 'horseRace'
  state.genieousness = 95
  state.bonuses.wagers.push({ event: 'genie', owner: 'other', target: 'new', amount: 10, multiplier: 3 })
  state.players[3].stats.gold -= 10
  const restore = (s: GameState) => {
    validateGameState(s, games)
    return new Progression(JSON.parse(JSON.stringify(s)), deps)
  }
  const m = restore(state)
  const advance = (ms: number) => {
    now += ms
    m.tick()
  }
  const expire = () => advance(m.until - now)
  const play = () => {
    for (const p of roster) m.markReady(p.id)
    expect(m.begin()).toBe(true)
    m.finish('genie', () => {})
    expire()
    expire()
  }
  return { m, advance, expire, play, restore }
}
it('honors a pending showdown even if the Genie wins the set and pays the outgoing Genie once', () => {
  const { m, advance, expire, play, restore } = setup()
  expire()
  const [old, next, ally] = m.players
  m.wishes.grant(old, 'severancePay')
  m.wishes.grant(ally, 'myNakama')
  m.wishes.choosePartner(ally.id, old.id)
  m.wishes.grant(ally, 'iVotedForTheOtherOne')
  next.hasOrangeHead = true
  play()
  expect(m.phase).toBe('vote')
  for (const [id, p] of m.prompts) m.choose(id, p.id, [id === ally.id ? 1 : 0], true)
  expect(m.genieousness).toBe(100)
  expect(m.phase).toBe('ready')
  play()
  expect(m.phase).toBe('relic')
  m.options.relics.battleCry.intervalSeconds = [1, 1]
  m.bonus.acquire(ally, 'battleCry')
  advance(29000)
  expire()
  expect(m.phase).toBe('showdownReady')
  expect(m.humanity).toBe(3)
  const before = m.checkpoint([])
  advance(9000)
  const saved = m.checkpoint([])
  const active = before.bonuses.tasks.find((t) => t.active)!.active!
  expect(saved.bonuses.tasks.find((t) => t.active)!.active).toMatchObject({
    start: active.start + 9000,
    until: active.until + 9000,
  })
  expect(saved.bonuses.tasks.map((t) => t.due)).toEqual(before.bonuses.tasks.map((t) => t.due + 9000))
  const resumed = restore(saved)
  const result = {
    winner: 'new',
    prizes: [
      { stat: 'strength', amount: 1 },
      { stat: 'strength', amount: 1 },
    ],
  } as const
  const hands = [m, resumed]
  for (const h of hands) {
    for (const p of roster) h.markReady(p.id)
    expect(h.begin()).toBe(true)
    expect(() => h.checkpoint([])).toThrow(/running/)
  }
  advance(12000)
  for (const h of hands) {
    const changed = vi.fn()
    h.bus.on('round.ended', changed)
    const gold = h.leader.stats.gold
    expect(h.finishShowdown(result)).toBe(true)
    expect(h.finishShowdown(result)).toBe(false)
    expect(changed).not.toHaveBeenCalled()
    expect(h.players[0].stats).toMatchObject({ gold: gold + 100, strength: 3 })
    expect(h.players[2].stats).toMatchObject({ iq: 99, strength: 3 })
    expect(h.players[3].stats.gold).toBe(120)
    expect(h.leader.hasOrangeHead).toBe(false)
    expect(h.checkpoint([])).toMatchObject({
      phase: 'handoff',
      genieousness: 0,
      humanity: 0,
      number: 3,
      genie: 'new',
      bonuses: { wagers: [] },
    })
  }
  expect(m.checkpoint([])).toEqual(resumed.checkpoint([]))
  const after = restore(m.checkpoint([]))
  expire()
  after.tick()
  expect(after.checkpoint([])).toEqual(m.checkpoint([]))
  expect(m.phase).toBe('spin')
})
it('ends immediately and refunds a prediction when the final human gains a head', () => {
  const { m, expire } = setup()
  expire()
  m.genieousness = 100
  for (const p of m.players.slice(1)) p.hasOrangeHead = true
  m.tick()
  expect(m.phase).toBe('victory')
  expect(m.players[3].stats.gold).toBe(100)
})
