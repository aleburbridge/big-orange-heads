import { createPlayer } from '../players'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, Options, Player, Round, Side } from '../types'
import defaults from '../../spec/big-orange-heads-options.json'
import { asyncChess, horseRace } from './index'
import { raceCamera, raceView } from './raceBroadcast'
import { legal, setup } from './chess'
import { applyResult } from '../roundEffects'

// Drive the actual host instances without a browser, using a manually stepped clock.
function fixture(count = 3) {
  const node = () => ({
    style: { setProperty() {} },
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
    expect(states[2].until).toBe(0)
    move('2', 24, 32)
    expect(states[2].until).toBe(3000)
    advance(2999)
    move('1', 24, 32)
    game.reconnect!('1')
    expect(states[1].last).toEqual([24, 32])
    advance(1)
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
  it.each([2, 3, 4, 5, 6, 7])('fields one pawn rank per human for %i humans', (n) => {
    const board = setup(n)
    expect(board.filter((s) => s?.piece === 'p')).toHaveLength(n * 8)
    expect(board.length).toBe(Math.max(8, n + 4) * 8)
    expect(board.slice(n * 8, -16).every((s) => !s)).toBe(true)
    expect(legal(board, board.length - 16, board.length - 32)).toBe(true)
    expect(legal(board, board.length - 1, board.length)).toBe(false)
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
  it('paces shots by the match clock and uses strides only to cue cuts', () => {
    const camera = raceCamera()
    expect(camera(0, 30)).toBe(640)
    expect(camera(0.01, 42)).toBe(640)
    expect(camera(0.2, 54)).toBe(700)
    expect(camera(0.24, 54)).toBe(700)
    expect(camera(0.25, 55)).toBe(2130)
    expect(camera(0.3, 67)).toBe(2190)
    expect(camera(0.9, 80)).toBe(6840)
    expect(camera(0.99, 800)).toBeLessThan(6980)
    expect(camera(1, 801)).toBe(6980)
  })
  it('matches the recorded horse view before and after every sampled turn and camera cut', () => {
    const cuts = [2125, 2585, 3095, 3510, 4450, 4860, 5570, 6160]
    const views = [
      [0, false],
      [1, false],
      [2, false],
      [1, true],
      [0, true],
      [3, true],
      [4, false],
      [3, false],
      [0, false],
    ]
    function expectView(frame: number, index: number) {
      const { row, mirror } = raceView(frame)
      expect([row, mirror]).toEqual(views[index])
    }
    cuts.forEach((frame, i) => {
      expectView(frame - 5, i)
      expectView(frame, i + 1)
    })
    const camera = raceCamera()
    expectView(camera(0.25, 30), 1)
    expectView(camera(0.5, 55), 3)
    expectView(camera(0.7, 78), 4)
    expectView(camera(0.875, 99), 8)
  })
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
  it('keeps the same race number and distance when a rider reconnects', () => {
    const { r, states } = fixture(8)
    const race = horseRace.start(r)
    expect(r.players.map(({ id }) => states[id].number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    race.input!('7', { foot: 'left', tap: 1 })
    race.reconnect!('7')
    expect(states[7]).toMatchObject({ number: 8, distance: 1, resync: true })
    race.stop!()
  })
  it('double stride follows the current side', () => {
    const { r, states } = fixture(2)
    r.modifier = { side: 'humans', id: 'gallop' }
    const game = horseRace.start(r)
    for (let i = 1; i <= 6; i++) game.input!('1', { tap: i, foot: i % 2 ? 'left' : 'right' })
    expect(states[1].distance).toBe(7)
  })
})

it.each([2, 3, 4, 5, 6, 7, 8])('adjusts each Genie benefit and strength for %i players', (count) => {
  const { r, states, players } = fixture(count)
  players[0].stats.strength += 10
  asyncChess.start(r).stop!()
  expect(states[0].deadline).toBe((60 - (count - 2) * 2 - 5) * 1000)
  horseRace.start(r).stop!()
  expect(states[0].lead).toBe(Math.round((count - 1 + 5) * 1.6))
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
})
