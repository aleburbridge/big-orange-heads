import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, Options, PlayerState, Round, Side } from '../types'
import defaults from '../../spec/big-orange-heads-options.json'
import { asyncChess, horseRace } from './index'
import {
  gapLabel,
  leader,
  lanes,
  lap,
  progressAt,
  radius,
  raceCamera,
  raceView,
  straightX,
  straightY,
  trackPoint,
} from './raceTrack'
import { heat, slowdownAt, standings } from './raceField'
import { contacts, fences, hurdle } from './raceHurdles'
import { legal, setup } from './chess'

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
  const players: PlayerState[] = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: 'Player ' + i,
    hasOrangeHead: false,
    iq: 100,
    wishIds: [],
  }))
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
    adjustIq: vi.fn(),
    twist: 'classic',
    send: (id, message) => {
      states[id] = structuredClone(message) as Record<string, unknown>
    },
    finish: (winner) => {
      winners.push(winner)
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
  it('keeps bishops on opposite colors and the king between rooks in Chess960', () => {
    for (const roll of [0, 0.16, 0.25, 0.52, 0.74, 0.99]) {
      const rank = setup(4, '960', () => roll)
        .slice(-8)
        .map((s) => s!.piece)
        .join('')
      expect(rank.split('').sort().join('')).toBe('BBKNNQRR')
      expect(rank.indexOf('B') % 2).not.toBe(rank.lastIndexOf('B') % 2)
      expect(rank.indexOf('K')).toBeGreaterThan(rank.indexOf('R'))
      expect(rank.indexOf('K')).toBeLessThan(rank.lastIndexOf('R'))
    }
  })
  it('uses distinct Gold and Silver moves for the Shogi twist', () => {
    const b = setup(1, 'shogi')
    const gold = b[58],
      silver = b[57]
    expect(gold?.piece).toBe('G')
    expect(silver?.piece).toBe('S')
    b[35] = gold
    expect(legal(b, 35, 34)).toBe(true)
    expect(legal(b, 35, 44)).toBe(false)
    b[35] = silver
    expect(legal(b, 35, 34)).toBe(false)
    expect(legal(b, 35, 44)).toBe(true)
  })
  it('halves both move clocks and stacks personal discounts independently', () => {
    const { r, states, players } = fixture()
    r.twist = 'bullet'
    players[1].wishIds = ['quick', 'quick']
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 24 })
    game.input!('0', { from: 48, to: 32 })
    expect(states[1].until).toBeCloseTo(1215)
    expect(states[0].until).toBe(1500)
    expect(states[2].until).toBe(0)
    game.stop!()
  })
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
  it('accepts teammate moves, resolves conflicts, restores waits without altering IQ', () => {
    const { r, states, players, winners, advance } = fixture()
    players[2].hasOrangeHead = true
    players[2].iq = 0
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
    expect(players.map((p) => p.iq)).toEqual([100, 100, 0])
    expect(r.adjustIq).not.toHaveBeenCalled()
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
  it('travels a continuous lap in every lane, including all four bends and the finish', () => {
    expect(lap).toBeCloseTo(2048 + 608 * Math.PI)
    const samples = Math.ceil(lap)
    for (const side of lanes) {
      const start = trackPoint(0, side)
      let previous = start
      let length = 0
      let largestStep = 0
      let largestTurn = 0
      for (let i = 1; i <= samples; i++) {
        const point = trackPoint(i / samples, side)
        const step = Math.hypot(point.x - previous.x, point.y - previous.y)
        length += step
        largestStep = Math.max(largestStep, step)
        largestTurn = Math.max(largestTurn, Math.abs(point.angle - previous.angle))
        previous = point
      }
      expect(previous.x).toBeCloseTo(start.x)
      expect(previous.y).toBeCloseTo(start.y)
      expect(previous.angle).toBeCloseTo(2 * Math.PI)
      expect(largestTurn).toBeLessThan(0.007)
      expect(largestStep).toBeLessThan(1.35)
      expect(length).toBeCloseTo(lap + 2 * Math.PI * side, 2)
    }
  })
  it('aligns the field with the rails and puts one continuous hurdle on each diagonal', () => {
    for (const [i, fence] of fences.entries()) {
      const inner = trackPoint(fence, -54)
      const outer = trackPoint(fence, 54)
      expect(inner.angle).toBeCloseTo(((2 * i + 1) * Math.PI) / 4)
      expect(outer.angle).toBe(inner.angle)
      expect(Math.hypot(outer.x - inner.x, outer.y - inner.y)).toBeCloseTo(108)
      for (const [point, side] of [
        [inner, -54],
        [outer, 54],
      ] as const) {
        expect(Math.hypot(Math.abs(point.x) - straightX, Math.abs(point.y) - straightY)).toBeCloseTo(
          radius + side,
        )
      }
    }
  })
  it('turns the sprites in the direction of travel on both halves of the oval', () => {
    const views: [number, boolean][] = [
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
    for (const [i, [row, mirror]] of views.entries()) {
      const angle = (i * Math.PI) / 4
      expect(raceView(angle, 2)).toEqual({ row, mirror })
      expect(raceView(angle, 8)).toEqual({ row: row * 4, mirror })
    }
    const poses = new Set(
      Array.from({ length: 32 }, (_, i) => JSON.stringify(raceView((i * Math.PI) / 16, 8))),
    )
    expect(poses.size).toBe(32)
  })
  it('follows the running leader at fixed zoom around the oval and marks gaps in meters', () => {
    for (const front of [0.1, ...fences, 0.97]) {
      const camera = raceCamera(front)
      const point = trackPoint(front, 0)
      expect(camera.zoom).toBe(0.875)
      expect(camera.x + point.x * camera.zoom).toBeCloseTo(128)
      expect(camera.y + point.y * camera.zoom).toBeCloseTo(128)
      expect(raceCamera(leader([front, 0.02, 0.04, 1]))).toEqual(camera)
      expect(raceCamera(front, true)).toEqual(raceCamera(0, true))
    }
    expect(gapLabel(0.75, 0.5, 320)).toBe('80m')
    expect(gapLabel(0.75, 0.7499, 320)).toBe('<1m')
    expect(gapLabel(0.75, 0.75, 320)).toBe('LEAD')
    expect(gapLabel(0.75, 1, 320)).toBe('FIN')
  })
  it('takes the best copy count per horse bonus and leaves unpicked horses unchanged', () => {
    const { r, players } = fixture()
    players[1].wishIds = ['jump', 'speed', 'speed']
    players[2].wishIds = ['jump', 'jump', 'speed']
    players[0].wishIds = ['speed']
    const draws = [0, 0, 0, 0, 0.64, 0.65, 0.799, 0.8]
    r.random = () => draws.shift() ?? 0.5
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    expect(race.field[0].jumps).toEqual([true, true, true, false])
    expect(race.field[0].strideMs).toBeCloseTo(40 / 1.3)
    expect(race.field[1].strideMs).toBeCloseTo(40 / 1.15)
    expect(race.field[2].strideMs).toBeCloseTo(40)
    expect(race.field[2].jumps).toEqual([false, false, false, false])
  })
  it('keeps nitro charges and peel throws private across pauses, retries and reconnects', () => {
    const { r, players, states, advance } = fixture()
    players[1].wishIds = ['nitro', 'nitro', 'peel', 'peel']
    players[2].wishIds = ['nitro']
    const game = horseRace.start(r)
    game.input!('0', { horse: 4 })
    game.input!('1', { horse: 1 })
    game.input!('2', { horse: 1 })
    game.paused!(true)
    game.input!('1', { nitro: 2 })
    game.paused!(false)
    expect(states[1]).toMatchObject({ nitro: 2, peels: 2 })
    game.input!('1', { peel: 5, peels: 2 })
    expect(states[1].targets).toEqual([1, 2, 3, 4])
    game.input!('1', { peel: 2, peels: 2 })
    game.input!('1', { nitro: 2 })
    game.input!('1', { nitro: 2 })
    game.input!('1', { peel: 1, peels: 2 })
    advance(800)
    game.reconnect!('1')
    expect(states[1]).toMatchObject({
      nitro: 1,
      rocket: true,
      peels: 1,
      targets: [1, 2, 3, 4],
      slowed: false,
    })
    expect(states[2]).toMatchObject({ nitro: 1, rocket: true, peels: 0, targets: [] })
    expect(states[0]).toMatchObject({ cause: 'banana', nitro: 0 })
    game.input!('1', { peel: 4, peels: 1 })
    expect(states[1]).toMatchObject({ peels: 0, targets: [] })
    game.input!('2', { nitro: 1 })
    advance(1500)
    expect(states[2]).toMatchObject({ nitro: 0, rocket: true })
    advance(1800)
    expect(states[1]).toMatchObject({ nitro: 1, rocket: false })
    game.stop!()
  })
  it('puts a peel ahead of the target and applies a slowdown or stacked Banana Boost at contact', () => {
    for (const wishes of [[], ['banana'], ['banana', 'banana']]) {
      const { r, players } = fixture()
      r.random = () => 0.5
      players[1].wishIds = ['peel', ...wishes]
      const race = heat(
        r,
        new Map([
          ['0', 2],
          ['1', 1],
          ['2', 1],
        ]),
      )
      const h = race.field[0]
      expect(race.use('1', { peel: 1, peels: 1 }, 0)).toBe(true)
      expect(race.use('1', { peel: 3, peels: 1 }, 0)).toBe(false)
      race.advance(299)
      expect(h.rate).toBe(1)
      race.advance(300)
      expect(h.rate).toBe(wishes.length ? 1.5 : 0.5)
      race.advance(2600)
      expect(h.rate).toBe(1)
      expect(h.distance).toBe(wishes.length ? 52 + 10 * wishes.length : 42)
    }
  })
  it('applies nitro mid-stride without changing the clock or rerolling jumps', () => {
    const { r, players } = fixture()
    r.random = () => 0.5
    players[0].wishIds = ['nitro']
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    expect(race.use('0', { nitro: 1 }, 25)).toBe(true)
    race.advance(2025)
    expect(race.field[1]).toMatchObject({ distance: 73, rate: 1, steps: 60 })
    expect(race.use('0', { nitro: 1 }, 2030)).toBe(false)
  })
  it('sends one shock per rail, only within the current range, including between strides', () => {
    function simulate(count: number, frames: boolean) {
      const { r, players } = fixture()
      players[0].wishIds = Array(count).fill('shock')
      r.options.minigames.horseRace.genieLeadPercentPerHuman = 1
      r.random = () => 0.25
      const race = heat(
        r,
        new Map([
          ['0', 2],
          ['1', 1],
          ['2', 1],
        ]),
      )
      if (frames) for (let i = 0; i < 8000; i += 13) race.advance(i)
      race.advance(8000)
      return race.field
    }
    const first = simulate(1, false)
    expect(first[1].shockRange).toBe(5)
    expect(first[0].slowdowns).toHaveLength(0)
    expect(simulate(2, false)[1].shockRange).toBe(10)
    expect(simulate(2, false)[0].slowdowns).toHaveLength(0)
    const field = simulate(3, false)
    expect(field[1].shockRange).toBe(15)
    expect(field).toEqual(simulate(3, true))
    expect(field[0].slowdowns).toEqual([
      { start: field[1].rails[0], end: field[1].rails[0] + 1000, cause: 'shock' },
    ])
    expect(field[1].slowdowns).toHaveLength(0)
    expect(field[3].slowdowns).toEqual(field[0].slowdowns)
  })
  it('accepts one legal pick per phone and restores private picks after a handoff', () => {
    const { r, states, advance, winners } = fixture(8)
    r.genieId = '7'
    const game = horseRace.start(r)
    expect(states[7]).toMatchObject({ choices: [1, 3, 4], predicting: true })
    expect(states[0].choices).toEqual([1, 3, 4])
    for (const horse of [2, 0, 5, 1.5, '1', null]) game.input!('0', { horse })
    game.input!('7', { horse: 2 })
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
    game.input!('7', { horse: 3 })
    game.input!('0', { horse: 1 })
    advance(250)
    game.reconnect!('3')
    expect(states[3]).toEqual(states[0])
    expect(states[0]).toMatchObject({ horse: 4, distance: 5 })
    game.reconnect!('7')
    expect(states[7]).toMatchObject({ horse: 2, prediction: 3, distance: 50 })
    expect(states[0].prediction).toBeUndefined()
    game.paused!(true)
    advance(0)
    game.paused!(false)
    expect(states[0].distance).toBe(5)
    game.stop!()
    advance(60000)
    expect(winners).toEqual([])
  })
  it.each([3, 4])('scores prediction #%i on a human win after an unpicked horse crosses', (horse) => {
    const { r, states, winners, advance } = fixture()
    r.options.minigames.horseRace.trackUnits = 4
    // #2 trails the field, but #4 is last among the three regular horses.
    const draws = [0, 0.9, 0.25, 0.8, ...Array(12).fill(0.25)]
    r.random = vi.fn(() => draws.shift()!)
    r.result = vi.fn()
    const game = horseRace.start(r)
    game.input!('0', { horse })
    game.input!('1', { horse: 3 })
    game.input!('2', { horse: 3 })
    advance(170)
    expect(winners).toEqual([])
    expect(states[1]).toMatchObject({ distance: 3, place: 2 })
    game.paused!(true)
    game.input!('2', { horse: 1 })
    game.paused!(false)
    advance(15)
    game.reconnect!('0')
    advance(20000)
    expect(r.random).toHaveBeenCalledTimes(16)
    expect(states[1]).toEqual(states[2])
    expect(winners).toEqual(['humans'])
    expect(r.result).toHaveBeenCalledWith(
      'Symboli Runner won in 0.2s' + (horse === 4 ? ' · Last place predicted! Humans lose 5 IQ.' : ''),
    )
    expect(vi.mocked(r.adjustIq).mock.calls).toEqual(
      horse === 4
        ? [
            ['1', -5],
            ['2', -5],
          ]
        : [],
    )
  })
  it('waits for every pick, excludes picking time and accepts any exact tie for last', () => {
    const { r, states, advance, winners } = fixture()
    r.result = vi.fn()
    r.options.choices.timeoutSeconds = 2
    r.random = () => 0.5
    const game = horseRace.start(r)
    game.input!('2', { horse: 4 })
    game.input!('0', { horse: 3 })
    game.input!('0', { horse: 4 })
    advance(90000)
    game.reconnect!('0')
    expect(states[0]).toMatchObject({ picked: 2, horse: 2, prediction: 3 })
    expect(states[1].seconds).toBeUndefined()
    expect(states[1].prediction).toBeUndefined()
    expect(states[1].horse).toBeUndefined()
    game.input!('1', { horse: 3 })
    expect([states[0].horse, states[1].horse, states[2].horse]).toEqual([2, 3, 4])
    advance(16000)
    expect(states[1].distance).toBe(300) // Two misses cost ten strides each.
    expect(winners).toEqual([])
    advance(15350)
    expect(states[0].distance).toBe(640)
    expect(winners).toEqual(['genie'])
    expect(r.result).toHaveBeenCalledWith(expect.stringContaining('Epona won in 31.4s'))
    expect(r.adjustIq).toHaveBeenCalledTimes(2)
  })
  it.each([1, 3, 4])(
    'scores prediction #%i at the finish between strides, including unbacked horses',
    (horse) => {
      const { r, advance, winners } = fixture()
      r.options.minigames.horseRace.trackUnits = 4
      // #1 and #4 have both completed three strides at 160 ms. #4 is further behind.
      const draws = [0.5, 0, 0.25, 0.6, ...Array(12).fill(0.25)]
      r.random = vi.fn(() => draws.shift()!)
      const game = horseRace.start(r)
      game.input!('0', { horse })
      game.input!('1', { horse: 1 })
      game.input!('2', { horse: 3 })
      advance(5000)
      advance(5000)
      expect(winners).toEqual(['genie'])
      expect(r.random).toHaveBeenCalledTimes(16)
      expect(vi.mocked(r.adjustIq).mock.calls).toEqual(
        horse === 4
          ? [
              ['1', -5],
              ['2', -5],
            ]
          : [],
      )
    },
  )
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
      for (const ms of initial) {
        expect(ms).toBeGreaterThanOrEqual(40)
        expect(ms).toBeLessThanOrEqual(60)
      }
      for (const t of frames) race.advance(t)
      const winner = race.advance(100000)
      expect(race.field.map((h) => h.strideMs)).not.toEqual(initial)
      expect(
        race.field
          .slice()
          .sort(standings)
          .find((h) => h.backers),
      ).toBe(winner)
      return { field: race.field, times: race.times, n, winner }
    }
    expect(simulate([])).toEqual(simulate(Array.from({ length: 8000 }, (_, i) => i * 10)))
  })
  it('doubles automatic stride distance in Sprint for every horse', () => {
    const { r } = fixture()
    r.twist = 'sprint'
    r.random = () => 0.5
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    expect(race.field.map((h) => h.lead)).toEqual([0, 13, 0, 0])
    race.advance(300)
    expect(race.field.map((h) => h.distance)).toEqual([12, 25, 12, 12])
    expect(progressAt(race.field[0], 325, 640)).toBeCloseTo(13 / 640)
  })
  it('rolls independently per regular horse and rail, even for shared and unpicked horses', () => {
    const { r } = fixture()
    const draws = [0.5, 0.5, 0.5, 0.5, 0, 0.49, 0.5, 0.99, 0.99, 0.5, 0.49, 0, 0.4, 0.6, 0.4, 0.6]
    r.random = vi.fn(() => draws.shift() ?? 0.5)
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    expect(race.field.map((h) => h.jumps)).toEqual([
      [true, true, false, false],
      [],
      [false, false, true, true],
      [true, false, true, false],
    ])
    expect(r.random).toHaveBeenCalledTimes(16)
    expect(race.advance(70000)?.number).toBe(2)
    expect(race.field.map((h) => h.slowdowns.length)).toEqual([2, 0, 2, 2])
  })
  it('halves the actual pace for one second from contact, even between strides', () => {
    const { r } = fixture()
    r.random = () => 0.5
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
      ]),
    )
    const h = race.field[0]
    const total = r.options.minigames.horseRace.trackUnits
    const start = contacts[0] * total * 50
    const position = (t: number) => {
      race.advance(t)
      return progressAt(h, t, total) * total
    }
    const before = position(start - 50)
    expect(slowdownAt(h, start - 1)).toBeUndefined()
    const hit = position(start)
    expect(hit - before).toBeCloseTo(1)
    expect(position(start + 500) - hit).toBeCloseTo(5)
    expect(slowdownAt(h, start + 999)).toBeDefined()
    expect(position(start + 1000) - hit).toBeCloseTo(10)
    expect(slowdownAt(h, start + 1001)).toBeUndefined()
    expect(position(start + 1100) - hit).toBeCloseTo(12)
    expect(h.slowdowns).toHaveLength(1)
  })
  it('lets a missed hurdle change the winner and the official splits', () => {
    const { r } = fixture()
    r.options.minigames.horseRace.genieLeadPercentPerHuman = 0
    // #1 starts 80 ms faster over eight strides. One miss costs 500 ms.
    const run = (jump: number) => {
      const draws = [0, 0.5, 0.5, 0.5, jump, ...Array(11).fill(0.25)]
      r.random = () => draws.shift() ?? 0.5
      const race = heat(
        r,
        new Map([
          ['0', 2],
          ['1', 1],
        ]),
      )
      return { horse: race.advance(70000)?.number, times: race.times }
    }
    expect(run(0.49)).toEqual({ horse: 1, times: [31920, 23920, 15920] })
    expect(run(0.5)).toEqual({ horse: 2, times: [32000, 24000, 16000] })
  })
  it('sends a shared slowdown to both backers and clears it after a pause and reconnect', () => {
    const { r, states, advance } = fixture()
    r.random = () => 0.5
    const game = horseRace.start(r)
    game.input!('0', { horse: 4 })
    game.input!('1', { horse: 1 })
    game.input!('2', { horse: 1 })
    advance(5000)
    expect(states[0].slowed).toBe(false)
    expect(states[1]).toMatchObject({ slowed: true, distance: 98 })
    game.paused!(true)
    game.reconnect!('2')
    expect(states[2]).toEqual(states[1])
    game.paused!(false)
    advance(1000)
    expect(states[1]).toMatchObject({ slowed: false, distance: 110 })
    expect(states[2]).toEqual(states[1])
    game.stop!()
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
      let n = 0
      r.random = () => (n++ < 16 ? 0.25 : draw)
      expect(heat(r, picks).advance(200)?.number).toBe(draw ? 2 : 1)
    }
  })
  it('rolls an extra shared hurdle per successful Genie wish before the race starts', () => {
    const { r, players } = fixture()
    players[0].wishIds = ['hurdles', 'hurdles', 'hurdles']
    const rolls = [0.79, 0.8, 0.2]
    r.random = () => rolls.shift() ?? 0.25
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 3],
      ]),
    )
    const layout = race.field[0].course.fences
    expect(layout).toHaveLength(6)
    expect(layout).toEqual(expect.arrayContaining(fences))
    race.advance(40000)
    for (const horse of race.field) {
      expect(horse.course.fences).toBe(layout)
      expect(horse.rails).toHaveLength(6)
      if (!horse.genie) expect(horse.jumps).toHaveLength(6)
    }
  })
  it('spaces the four hurdles so a horse can land before jumping again', () => {
    expect(fences).toHaveLength(4)
    for (const [i, fence] of fences.entries()) {
      expect(fence).toBeGreaterThan((fences[i - 1] ?? 0) + 84 / lap)
      expect(fence).toBeLessThan(1 - 42 / lap)
    }
    expect(hurdle(0, 'miss')).toEqual({ jump: 0, impact: 0 })
    expect(hurdle(0, 'jump')).toMatchObject({ jump: 25, impact: 0 })
    expect(hurdle(0, 'smash').jump).toBe(0)
    expect(hurdle(0, 'smash').impact).toBeGreaterThan(0)
    expect(hurdle(-50, 'smash').impact).toBe(0)
    expect(hurdle(50, 'smash').impact).toBe(1)
    expect(hurdle(50, 'jump').jump).toBe(0)
  })
})

it.each([2, 3, 4, 5, 6, 7, 8])('adjusts each Genie benefit for %i players', (count) => {
  const { r, states } = fixture(count)

  asyncChess.start(r).stop!()
  expect(states[0].deadline).toBe((60 - (count - 2) * 2) * 1000)
  const race = heat(r, new Map([['0', 2]]))
  expect(race.field[1].lead).toBe(Math.round(((count - 1) * 640) / 100))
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
  check(horseRace, 'horseRace.strideMs', (o) => (o.minigames.horseRace.strideMs = 0))
  check(horseRace, 'horseRace.trackUnits', (o) => (o.minigames.horseRace.trackUnits = 0))
})
