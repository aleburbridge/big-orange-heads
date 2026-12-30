import { createPlayer } from '../players'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, Options, Player, Round, Side } from '../types'
import defaults from '../../spec/big-orange-heads-options.json'
import { asyncChess, horseRace, pachinko } from './index'
import { legal, setup } from './chess'
import { layout, launch, step } from './pinball'
import { applyResult } from '../roundEffects'

// Drive the actual host instances without a browser, using a manually stepped clock.
function fixture(count = 3) {
  const node = () => ({
    style: {},
    classList: { toggle() {} },
    append() {},
    remove() {},
  })
  vi.stubGlobal('document', { createElement: node })
  let frame: () => void = () => {}
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => {
    frame = f
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = () => {}
  })
  const players: Player[] = Array.from({ length: count }, (_, i) =>
    createPlayer(String(i), 'Player ' + i, defaults.startingStats),
  )
  const states: Record<string, Record<string, unknown>> = {}
  const winners: Side[] = []
  let now = 0
  const r: Round = {
    options: structuredClone(defaults),
    now: () => now,
    screen: node() as unknown as HTMLElement,
    players,
    genieId: '0',
    roundNumber: 11,
    random: () => 0.4,
    emit: vi.fn(),
    send: (id, message) => {
      states[id] = structuredClone(message) as Record<string, unknown>
    },
    finish: (winner, accepted) => {
      winners.push(winner)
      applyResult(players, r.emit, accepted)
    },
  }
  return {
    r,
    players,
    states,
    winners,
    advance(ms: number) {
      now += ms
      frame()
    },
  }
}
afterEach(() => vi.unstubAllGlobals())

describe('Async Chess', () => {
  it('blocks sliding and diagonal pawn walks, allows knights to jump and captures diagonally', () => {
    const b = setup()
    expect(b.filter(Boolean)).toHaveLength(24)
    expect(legal(b, 8, 24)).toBe(true)
    expect(legal(b, 8, 17)).toBe(false)
    expect(legal(b, 57, 40)).toBe(true)
    expect(legal(b, 56, 40)).toBe(false)
    expect(legal(b, 15, 24)).toBe(false)
    b[16] = b[48]
    b[17] = b[49]
    expect(legal(b, 8, 24)).toBe(false)
    expect(legal(b, 8, 17)).toBe(true)
    expect(legal(b, 8, 16)).toBe(false)
    expect(legal(b, 8, 8)).toBe(false)
  })
  it('accepts teammate moves, resolves conflicts, restores waits and awards IQ once', () => {
    const { r, states, players, winners, advance } = fixture()
    players[2].hasOrangeHead = true
    players[2].stats.iq = 0
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('0', 8, 24)
    expect(states[0].until).toBe(0)
    move('1', 8, 24)
    move('1', 9, 25)
    move('2', 8, 16)
    move('2', 24, 32)
    expect(states[2].until).toBe(0)
    move('2', 9, 25)
    expect(states[2].until).toBe(3000)
    advance(2999)
    move('1', 24, 32)
    game.reconnect!('1')
    expect(states[1].last).toEqual([9, 25])
    advance(1)
    move('1', 24, 32)
    advance(3000)
    move('1', 32, 40)
    advance(3000)
    move('1', 40, 49)
    advance(3000)
    move('1', 49, 56)
    advance(60000)
    expect(winners).toEqual(['humans'])
    expect(players.map((p) => p.stats.iq)).toEqual([101, 101, 0])
    expect(r.emit).toHaveBeenCalledTimes(2)
    game.stop!()
  })
  it('holds on timeout and ignores paused inputs', () => {
    const { r, states, advance, winners } = fixture(2)
    const game = asyncChess.start(r)
    game.paused!(true)
    game.input!('1', { from: 8, to: 24 })
    expect(states[1].last).toEqual([])
    game.paused!(false)
    advance(60000)
    expect(winners).toEqual(['genie'])
  })
})

describe('Horse Race', () => {
  it('rejects repeated and replayed taps and accepts the first finisher', () => {
    const { r, states, players, winners } = fixture()
    r.options.minigames.horseRace.trackUnits = 3
    const game = horseRace.start(r)
    const press = (tap: number, foot: string, id = '1') => game.input!(id, { tap, foot })
    press(1, 'right')
    press(2, 'right')
    press(1, 'left')
    press(2, 'left', '2')
    game.reconnect!('1')
    expect(states[1]).toMatchObject({ distance: 1, taps: 1, foot: 'right' })
    expect(states[2].distance).toBe(0)
    game.paused!(true)
    press(2, 'left')
    game.paused!(false)
    expect(states[1].distance).toBe(1)
    press(2, 'left')
    press(3, 'right')
    press(1, 'left', '0')
    expect(winners).toEqual(['humans'])
    expect(players.map((p) => p.stats.iq)).toEqual([90, 90, 90])
  })
  it('double stride follows the current side', () => {
    const { r, states } = fixture(2)
    r.modifier = { side: 'humans', id: 'gallop' }
    const game = horseRace.start(r)
    for (let i = 1; i <= 6; i++) game.input!('1', { tap: i, foot: i % 2 ? 'left' : 'right' })
    expect(states[1].distance).toBe(7)
  })
})

describe('Pachinko', () => {
  it('bounces off a peg, breaks a dead-center bounce and settles', () => {
    const field = layout(9)
    const body = launch(0.5, 0.5, 0.5)
    let bounced = false,
      pocket
    for (let tick = 0; tick < 1900 && pocket === undefined; tick++) {
      pocket = step(body, field)
      if (body.vy < 0) bounced = true
    }
    expect(bounced).toBe(true)
    expect(pocket).toBeGreaterThanOrEqual(0)
    expect(pocket).toBeLessThan(9)
  })
  it.each([
    [0.499, 'genie'],
    [0.5, 'humans'],
  ])('draws between tied sides with seven human leaders at %f', (roll, expected) => {
    const { r, players, advance, winners } = fixture(8)
    r.random = () => roll
    Object.assign(r.options.minigames.pachinko, {
      ballsPerPlayer: 1,
      pocketPointsLeftToRight: [50],
      geniePointsPerHuman: 0,
    })
    const game = pachinko.start(r)
    for (const p of players) game.input!(p.id, { launchId: 1, kind: 'drop', x: 0.5 })
    advance(9000)
    advance(1000)
    expect(winners).toEqual([expected])
  })
  it('scores simultaneous drops once and rejects late aim and forged landings', () => {
    const { r, states, winners, advance, players } = fixture(8)
    Object.assign(r.options.minigames.pachinko, {
      ballsPerPlayer: 2,
      pocketPointsLeftToRight: [50],
      geniePointsPerHuman: 0,
    })
    r.modifier = { id: 'first', side: 'humans' }
    const game = pachinko.start(r)
    for (const p of players) {
      for (const launchId of [1, 1, 2, 3]) {
        game.input!(p.id, { launchId, kind: 'drop', x: 0.5 })
        game.input!(p.id, { launchId, kind: 'aim', x: 0.7, at: 90 })
        game.input!(p.id, { launchId, kind: 'land', points: 1e5 })
      }
      expect(states[p.id].sent).toBe(2)
    }
    advance(9000)
    game.reconnect!('1')
    expect(states[1]).toMatchObject({ landed: 2, points: 150 })
    expect(states[0]).toMatchObject({ landed: 2, points: 100 })
    advance(1000)
    advance(1000)
    expect(winners).toEqual(['humans'])
    expect(players[0].stats.iq).toBe(92)
  })
})

it.each([2, 3, 4, 5, 6, 7, 8])('adjusts each Genie benefit and strength for %i players', (count) => {
  const { r, states, players } = fixture(count)
  players[0].stats.strength += 10
  asyncChess.start(r).stop!()
  expect(states[0].deadline).toBe((60 - (count - 2) * 2 - 5) * 1000)
  horseRace.start(r).stop!()
  expect(states[0].lead).toBe(Math.round((count - 1 + 5) * 0.8))
  pachinko.start(r).stop!()
  expect(states[0].points).toBe((count - 1) * 5 + 10)
})

it('reports the exact invalid key before play', () => {
  const check = (game: Game, key: string, edit: (o: Options) => void) => {
    const o = structuredClone(defaults)
    game.validate(o)
    edit(o)
    expect(() => game.validate(o)).toThrow('minigames.' + key)
  }
  check(
    asyncChess,
    'asyncChess.moveCooldownSeconds',
    (o) => (o.minigames.asyncChess.moveCooldownSeconds = -1),
  )
  check(horseRace, 'horseRace.trackUnits', (o) => (o.minigames.horseRace.trackUnits = 0))
  check(
    pachinko,
    'pachinko.pocketPointsLeftToRight[1]',
    (o) => (o.minigames.pachinko.pocketPointsLeftToRight[1] = -1),
  )
})
