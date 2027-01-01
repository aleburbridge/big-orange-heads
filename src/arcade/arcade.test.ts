import { createPlayer } from '../players'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, Options, Player, Round, Side } from '../types'
import defaults from '../../spec/big-orange-heads-options.json'
import { asyncChess, horseRace } from './index'
import { raceCamera, raceView } from './raceBroadcast'
import { heat, standings } from './raceField'
import { fences, hurdle } from './raceHurdles'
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

describe('Playing the Ponies', () => {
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
  it('accepts one legal pick per phone and restores private picks after a handoff', () => {
    const { r, states, advance, winners } = fixture(8)
    r.genieId = '7'
    const game = horseRace.start(r)
    expect(states[7].choices).toEqual([2])
    expect(states[0].choices).toEqual([1, 3, 4])
    for (const horse of [2, 0, 5, 1.5, '1', null]) game.input!('0', { horse })
    game.input!('7', { horse: 3 })
    game.input!('unknown', { horse: 1 })
    game.input!('0', { foot: 'left', tap: 1 })
    game.paused!(true)
    game.input!('1', { horse: 1 })
    game.paused!(false)
    expect(states[0].picked).toBe(0)
    game.input!('0', { horse: 4 })
    game.input!('0', { horse: 3 })
    game.reconnect!('0')
    expect(states[0]).toMatchObject({ horse: 4, picked: 1 })
    expect(states[1].horse).toBeUndefined()
    for (let i = 1; i < 7; i++) game.input!(String(i), { horse: 4 })
    game.input!('7', { horse: 2 })
    game.input!('0', { horse: 1 })
    advance(500)
    game.reconnect!('3')
    expect(states[3]).toEqual(states[0])
    expect(states[0]).toMatchObject({ horse: 4, distance: 5 })
    expect(states[7]).toMatchObject({ horse: 2, distance: 16 })
    game.paused!(true)
    advance(0)
    game.paused!(false)
    expect(states[0].distance).toBe(5)
    game.stop!()
    advance(60000)
    expect(winners).toEqual([])
  })
  it('keeps racing after an unpicked horse crosses and charges IQ exactly once', () => {
    const { r, states, players, winners, advance } = fixture()
    r.options.minigames.horseRace.trackUnits = 4
    const draws = [0, 0.9, 0.25, 0.8]
    r.random = vi.fn(() => draws.shift()!)
    r.result = vi.fn()
    const game = horseRace.start(r)
    game.input!('0', { horse: 2 })
    game.input!('1', { horse: 3 })
    game.input!('2', { horse: 3 })
    advance(245)
    expect(winners).toEqual([])
    expect(states[1]).toMatchObject({ distance: 3, place: 2 })
    game.paused!(true)
    game.input!('2', { horse: 1 })
    game.paused!(false)
    advance(75)
    game.reconnect!('0')
    advance(20000)
    expect(r.random).toHaveBeenCalledTimes(4)
    expect(states[1]).toEqual(states[2])
    expect(r.result).toHaveBeenCalledWith('Symboli Runner won in 0.3s')
    expect(winners).toEqual(['humans'])
    expect(players.map((p) => p.stats.iq)).toEqual([90, 90, 90])
  })
  it('fills missing legal picks at the deadline and excludes picking time from the result', () => {
    const { r, states, advance, winners } = fixture()
    r.result = vi.fn()
    r.options.choices.timeoutSeconds = 2
    r.random = () => 0.5
    const game = horseRace.start(r)
    game.input!('2', { horse: 4 })
    advance(1000)
    expect(states[0].seconds).toBe(1)
    advance(1000)
    game.input!('1', { horse: 1 })
    expect([states[0].horse, states[1].horse, states[2].horse]).toEqual([2, 3, 4])
    advance(16000)
    expect(winners).toEqual(['genie'])
    expect(r.result).toHaveBeenCalledWith('Ganondorf’s Horse won in 15.7s')
  })
  it('varies pace every eight strides independently of rendering and reconnects', () => {
    function simulate(frames: number[]) {
      const { r } = fixture()
      let n = 0
      r.random = () => ((n++ * 17) % 29) / 29
      const race = heat(
        r,
        new Map([
          ['0', 2],
          ['1', 3],
          ['2', 1],
        ]),
      )
      const initial = race.field.map((h) => h.strideMs)
      for (const t of frames) race.advance(t)
      const winner = race.advance(30000)
      expect(race.field.map((h) => h.strideMs)).not.toEqual(initial)
      expect(
        race.field
          .slice()
          .sort(standings)
          .find((h) => h.backers),
      ).toBe(winner)
      return { field: race.field, times: race.times, n, winner }
    }
    expect(simulate([])).toEqual(simulate(Array.from({ length: 2000 }, (_, i) => i * 10)))
  })
  it('gives each backed horse its side perk once and ignores all strength', () => {
    const { r, players } = fixture()
    r.random = () => 0.5
    players[1].stats.strength += 100
    const picks = new Map([
      ['0', 2],
      ['1', 1],
      ['2', 1],
    ])
    r.modifier = { side: 'humans', id: 'gallop' }
    const race = heat(r, picks)
    expect(race.field.map((h) => h.lead)).toEqual([0, 3, 0, 0])
    race.advance(600)
    expect(race.field.map((h) => h.distance)).toEqual([7, 9, 6, 6])
    r.modifier = { side: 'humans', id: 'flying-start' }
    expect(heat(r, picks).field.map((h) => h.lead)).toEqual([20, 3, 0, 0])
  })
  it('breaks an exact tie between picked horses without favoring the first lane', () => {
    const { r } = fixture()
    r.options.minigames.horseRace.trackUnits = 1
    const picks = new Map([
      ['0', 2],
      ['1', 1],
      ['2', 1],
    ])
    for (const draw of [0, 0.99]) {
      r.random = () => draw
      expect(heat(r, picks).advance(200)?.number).toBe(draw ? 2 : 1)
    }
  })
  it('spaces the four hurdles so a horse can land before jumping again', () => {
    expect(fences).toHaveLength(4)
    for (const [i, fence] of fences.entries()) {
      expect(fence).toBeGreaterThan((fences[i - 1] ?? 0) + 0.084)
      expect(fence).toBeLessThan(0.958)
    }
    expect(hurdle(0, false)).toMatchObject({ jump: 25, impact: 0 })
    expect(hurdle(0, true).jump).toBe(0)
    expect(hurdle(0, true).impact).toBeGreaterThan(0)
    expect(hurdle(-0.05, true).impact).toBe(0)
    expect(hurdle(0.05, true).impact).toBe(1)
    expect(hurdle(0.05, false).jump).toBe(0)
  })
})

it.each([2, 3, 4, 5, 6, 7, 8])('adjusts each Genie benefit and strength for %i players', (count) => {
  const { r, states, players } = fixture(count)
  players[0].stats.strength += 10
  asyncChess.start(r).stop!()
  expect(states[0].deadline).toBe((60 - (count - 2) * 2 - 5) * 1000)
  const race = heat(r, new Map([['0', 2]]))
  expect(race.field[1].lead).toBe(Math.round((count - 1) * 1.6))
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
