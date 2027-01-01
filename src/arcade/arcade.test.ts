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
import { bodyguard, canMoveBlack, legal, setup, type ChessState } from './chess'
import { eligibleWishes } from '../wishes'

// Drive the actual host instances without a browser, using a manually stepped clock.
function fixture(count = 3) {
  const nodes: HTMLElement[] = []
  const node = () => {
    const classes = new Map<string, boolean>()
    const el = {
      style: { setProperty() {} },
      classList: {
        toggle: (key: string, on: boolean) => classes.set(key, on),
        contains: (key: string) => classes.get(key),
      },
      append() {},
      remove() {},
    } as unknown as HTMLElement
    nodes.push(el)
    return el
  }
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
    screen: node(),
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
    nodes,
    advance(ms: number) {
      now += ms
      frame()
    },
  }
}
afterEach(() => vi.unstubAllGlobals())

describe('Async Chess', () => {
  it('uses the host clock for highlights, sends through lag and keeps early retries selected', () => {
    const { r, nodes, advance } = fixture()
    const send = vi.fn()
    const phone = asyncChess.controller({
      root: r.screen,
      options: r.options,
      playerId: '1',
      now: r.now,
      send,
    })
    const cells = () => nodes.filter((n) => n.className === 'ar-square')
    const tap = (i: number) => cells()[i].onclick!(null as unknown as PointerEvent)
    const board = setup(2)
    board[24] = { piece: 'p' }
    board[8] = null
    const frame: ChessState = { board, side: 'humans', now: 850, until: 3850, deadline: 60000, last: [8, 24] }
    phone.receive!(frame)
    tap(24)
    advance(2960)
    expect(nodes.find((n) => n.className === 'ar-tag')?.textContent).toBe('Wait 0.1 s')
    expect(cells()[32].classList.contains('ar-legal')).toBe(false)
    tap(32)
    expect(send).toHaveBeenCalledWith({ from: 24, to: 32 })
    phone.receive!({ ...frame, now: 3810, rejected: 'wait' })
    advance(40)
    expect(cells()[32].classList.contains('ar-legal')).toBe(true)
    expect(nodes.find((n) => n.className === 'ar-note')?.textContent).toMatch(/highlighted/)
    tap(32)
    expect(send).toHaveBeenCalledTimes(2)
    phone.stop!()
  })
  it('reports an early tap separately and accepts the retry at the exact deadline', () => {
    const { r, states, advance } = fixture()
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 24 })
    advance(2999)
    game.input!('1', { from: 24, to: 32 })
    expect(states[1]).toMatchObject({ now: 2999, until: 3000, rejected: 'wait', last: [8, 24] })
    advance(1)
    game.input!('1', { from: 24, to: 32 })
    expect(states[1].last).toEqual([24, 32])
    game.stop!()
  })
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
  it('shares moves and promotes on the last rank, but only capturing the king wins', () => {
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
    expect(states[2].board).toMatchObject({ 56: { piece: 'q' } })
    expect(winners).toEqual([])
    for (let from = 56; from < 60; from++) {
      advance(3000)
      move('2', from, from + 1)
    }
    advance(60000)
    expect(winners).toEqual(['humans'])
    expect(players.map((p) => p.iq)).toEqual([100, 100, 0])
    expect(vi.mocked(r.adjustIq).mock.calls).toEqual([
      ['1', 1, undefined],
      ['1', 1, undefined],
    ])
    game.stop!()
  })
  it.each([2, 3, 4, 5, 6, 7])('starts %i humans with two center rooks and the remaining pawns', (n) => {
    const board = setup(n)
    expect(
      board
        .slice(0, 8)
        .map((s) => s?.piece)
        .join(''),
    ).toBe('ppprrppp')
    expect(board.filter((s) => s?.piece === 'p')).toHaveLength(n * 8 - 2)
    expect(board.length).toBe(Math.max(8, n + 4) * 8)
    expect(board.slice(n * 8, -16).every((s) => !s)).toBe(true)
    expect(legal(board, board.length - 16, board.length - 32)).toBe(true)
    expect(legal(board, board.length - 1, board.length)).toBe(false)
  })
  it('lets either human use the starting rooks once the pawns clear a path', () => {
    const { r, states, advance } = fixture()
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 3, 19)
    expect(states[1].until).toBe(0)
    move('1', 11, 27)
    move('0', 3, 19)
    expect(states[0].until).toBe(0)
    move('2', 3, 19)
    expect(states[0].last).toEqual([3, 19])
    advance(3000)
    move('1', 19, 17)
    expect(states[2].last).toEqual([19, 17])
    game.stop!()
  })
  it('counts rook and queen moves when no pawn can advance', () => {
    const board = setup(2).fill(null)
    board[8] = { piece: 'p' }
    board[16] = { piece: 'P' }
    expect(canMoveBlack(board)).toBe(false)
    board[0] = { piece: 'r' }
    expect(canMoveBlack(board)).toBe(true)
    expect(legal(board, 0, 9)).toBe(false)
    expect(legal(board, 0, 16)).toBe(false)
    board[0] = { piece: 'q' }
    expect(canMoveBlack(board)).toBe(true)
    expect(legal(board, 0, 9)).toBe(true)
    expect(legal(board, 0, 8)).toBe(false)
  })
  it('offers each pawn upgrade once per human and never to White', () => {
    const { players } = fixture()
    players[1].wishIds = ['rook', 'queen']
    const available = players.map((p) =>
      eligibleWishes(asyncChess, p, '0', players.length - 1).map((w) => w.id),
    )
    for (const key of ['rook', 'queen']) {
      expect(available[0]).not.toContain(key)
      expect(available[1]).not.toContain(key)
      expect(available[2]).toContain(key)
    }
    expect(available[1].length).toBeGreaterThanOrEqual(5)
  })
  it('spends Fortify on the first accepted pawn move per player each round', () => {
    const { r, states, players, advance } = fixture()
    players[1].wishIds = ['rook', 'march']
    players[2].wishIds = ['rook']
    for (let round = 0; round < 2; round++) {
      const game = asyncChess.start(r)
      const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
      move('1', 8, 17)
      move('2', 8, 24)
      move('1', 24, 25)
      expect(states[1].until).toBe(r.now() + 3000)
      move('1', 10, 26)
      advance(3000)
      move('1', 10, 26)
      expect(states[1].until).toBe(r.now() + 2550)
      game.reconnect!('1')
      advance(3000)
      move('1', 11, 27)
      const board = states[2].board as ChessState['board']
      expect([25, 26, 27].map((i) => board[i]?.piece)).toEqual(['r', 'r', 'p'])
      game.stop!()
    }
  })
  it('crowns a first capture, saves Fortify, then shares both upgrades with teammates', () => {
    const { r, states, players, advance } = fixture()
    players[1].wishIds = ['rook', 'queen', 'study']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('2', 8, 24)
    move('0', 49, 33)
    move('1', 24, 33)
    expect(states[2].board).toMatchObject({ 33: { piece: 'q' } })
    expect(r.adjustIq).toHaveBeenCalledWith('1', 6, undefined)
    advance(3000)
    move('2', 33, 51)
    move('1', 9, 25)
    move('0', 53, 37)
    advance(3000)
    move('2', 12, 28)
    move('1', 28, 37)
    const board = states[0].board as ChessState['board']
    expect([51, 25, 37].map((i) => board[i]?.piece)).toEqual(['q', 'r', 'p'])
    game.stop!()
  })

  it('leaves one spent pawn on the first capture, even if the capturing pawn upgrades', () => {
    const { r, states, players, advance } = fixture()
    players[1].wishIds = ['mitosis', 'queen']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 8, 24)
    move('0', 49, 33)
    advance(3000)
    move('1', 24, 33)
    const board = states[2].board as ChessState['board']
    expect(board[24]).toEqual({ piece: 'p' })
    expect(board[33]?.piece).toBe('q')
    expect(legal(board, 24, 40)).toBe(false)
    move('2', 12, 28)
    move('0', 53, 37)
    advance(3000)
    move('1', 28, 37)
    expect(states[2].board).toMatchObject({ 28: null, 37: { piece: 'p' } })
    game.stop!()
  })
  it.each([
    ['classic', 'n'],
    ['shogi', 's'],
  ])('copies a captured %s piece with black movement', (twist, copy) => {
    const { r, players, states, advance } = fixture()
    r.twist = twist
    players[1].wishIds = ['theft']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 9, 25)
    advance(3000)
    move('1', 25, 33)
    if (twist === 'classic') move('0', 57, 40)
    else {
      move('0', 48, 32)
      advance(3000)
      move('0', 57, 48)
      advance(3000)
      move('0', 48, 40)
    }
    advance(3000)
    move('1', 33, 40)
    const board = states[2].board as ChessState['board']
    expect(board[40]?.piece).toBe(copy)
    expect(legal(board, 40, 50)).toBe(copy === 'n')
    expect(legal(board, 40, 49)).toBe(copy === 's')
    if (copy === 's') expect(legal(board, 40, 48)).toBe(true)
    game.stop!()
  })
  it('only offers Group Project with three humans and counts distinct movers on one pawn', () => {
    const { r, players, states, advance } = fixture(4)
    for (const n of [2, 3])
      expect(eligibleWishes(asyncChess, players[1], '0', n).some((w) => w.id === 'project')).toBe(n === 3)
    players[1].wishIds = ['project']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 16, 24)
    move('2', 24, 32)
    advance(3000)
    move('1', 32, 40)
    expect(states[1].board).toMatchObject({ 40: { piece: 'p' } })
    move('3', 40, 49)
    expect(states[1].board).toMatchObject({ 49: { piece: 'p' } })
    expect(states[1].project).toContain(49)
    expect(states[2].project).toBeUndefined()
    game.stop!()
  })
  it('promotes on the third handoff and saves an unused rook for another pawn', () => {
    const { r, states, players, advance } = fixture(4)
    players[1].wishIds = ['project', 'rook']
    const game = asyncChess.start(r)
    game.input!('2', { from: 16, to: 24 })
    game.input!('3', { from: 24, to: 32 })
    game.input!('1', { from: 32, to: 40 })
    expect(states[1].board).toMatchObject({ 40: { piece: 'q' } })
    advance(3000)
    game.input!('1', { from: 17, to: 25 })
    expect(states[1].board).toMatchObject({ 25: { piece: 'r' } })
    game.stop!()
  })
  it('resets only the passer when another human captures with the passed piece', () => {
    const { r, players, states } = fixture(4)
    players[1].wishIds = ['alley', 'rook']
    const game = asyncChess.start(r)
    game.input!('1', { from: 16, to: 32 })
    game.input!('3', { from: 17, to: 33 })
    game.input!('2', { from: 32, to: 56 })
    expect(states[1].until).toBe(3000)
    game.input!('2', { from: 32, to: 48 })
    expect(states[1].until).toBe(0)
    expect(states[2].until).toBe(3000)
    expect(states[3].until).toBe(3000)
    game.input!('1', { from: 48, to: 56 })
    expect(states[1].last).toEqual([48, 56])
    game.stop!()
  })
  it('charges only the last mover when White captures a shared piece, updating live move rights', () => {
    const { r, players, states, advance } = fixture()
    players[2].wishIds = ['reckless']
    players[2].iq = 40
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 24 })
    game.input!('2', { from: 24, to: 32 })
    game.input!('0', { from: 49, to: 41 })
    expect(states[2].moves).toMatchObject({ straight: false })
    advance(3000)
    game.input!('0', { from: 41, to: 32 })
    game.input!('0', { from: 41, to: 32 })
    expect(r.adjustIq).toHaveBeenCalledExactlyOnceWith('2', -1, 'Piece lost')
    expect(states[2].moves).toMatchObject({ straight: true })
    expect(states[0].board).toMatchObject({ 32: { piece: 'P' } })
    expect(JSON.stringify(states[0].board)).not.toContain('lastMover')
    game.stop!()
  })
  it('shares the live IQ rule with the correct phone and disables it at 40 IQ', () => {
    const { r, states, players, advance } = fixture()
    players[1].wishIds = ['reckless', 'study']
    players[1].iq = 35
    players[2].wishIds = ['reckless']
    players[2].iq = 40
    const game = asyncChess.start(r)
    game.input!('2', { from: 8, to: 24 })
    game.input!('0', { from: 48, to: 32 })
    expect(states[1].moves).toMatchObject({ straight: true })
    expect(states[2].moves).toMatchObject({ straight: false })
    advance(3000)
    game.input!('2', { from: 24, to: 32 })
    expect(states[2].rejected).toBe('changed')
    game.input!('1', { from: 24, to: 32 })
    expect(states[1].last).toEqual([24, 32])
    expect(states[1].moves).toMatchObject({ straight: false })
    const blocked = setup(2).fill(null)
    blocked[8] = { piece: 'p' }
    blocked[16] = { piece: 'R' }
    expect(canMoveBlack(blocked, { straight: true })).toBe(true)
    game.stop!()
  })
  it('wraps only across files and checks blockers along both routes', () => {
    const board = setup(7).fill(null)
    const wrap = { wrap: true }
    board[8] = { piece: 'p' }
    board[23] = { piece: 'R' }
    expect(legal(board, 8, 23)).toBe(false)
    expect(legal(board, 8, 23, wrap)).toBe(true)
    board[8] = { piece: 'n' }
    expect(legal(board, 8, 30, wrap)).toBe(false)
    expect(legal(board, 8, 31, wrap)).toBe(true)
    board[8] = { piece: 'r' }
    board[9] = { piece: 'p' }
    expect(legal(board, 8, 14, wrap)).toBe(true)
    board[15] = { piece: 'p' }
    expect(legal(board, 8, 14, wrap)).toBe(false)
    board.fill(null)
    board[7] = { piece: 'b' }
    expect(legal(board, 7, 81, wrap)).toBe(true)
    board[8] = { piece: 'p' }
    expect(legal(board, 7, 81, wrap)).toBe(false)
    board[80] = { piece: 'p' }
    expect(legal(board, 80, 0, wrap)).toBe(false)
  })
  it('cannot guard across a rank boundary or with an enemy piece', () => {
    const board = setup().fill(null)
    board[8] = { piece: 'K' }
    board[7] = { piece: 'P' }
    board[9] = { piece: 'p' }
    expect(bodyguard(board)).toBeUndefined()
    board[17] = { piece: 'B' }
    expect(bodyguard(board)).toBe(17)
  })
  it('sacrifices the highlighted guard once, redirects the attacker and leaves the king alive', () => {
    const { r, players, states, winners, advance } = fixture(4)
    players[0].wishIds = ['guard']
    players[1].wishIds = ['rook']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 20, 36)
    move('2', 36, 52)
    expect(states[3].guard).toBe(51)
    move('3', 52, 60)
    expect(states[3].board).toMatchObject({ 51: { piece: 'r' }, 52: null, 60: { piece: 'K' } })
    expect(states[0].guard).toBeUndefined()
    expect(winners).toEqual([])
    advance(3000)
    move('1', 51, 52)
    move('2', 52, 60)
    expect(winners).toEqual(['humans'])
    game.stop!()
  })
  it('requires a deliberate adjacent trade, preserves pawn wishes and charges the normal clock', () => {
    const { r, states, players, advance } = fixture()
    players[1].wishIds = ['trade', 'rook', 'study', 'march']
    const game = asyncChess.start(r)
    const swap = (id: string, from: number, to: number) => game.input!(id, { from, to, trade: true })
    swap('2', 3, 11)
    swap('1', 3, 14)
    swap('1', 7, 8)
    game.input!('1', { from: 3, to: 11 })
    expect(states[1].last).toEqual([])
    swap('1', 11, 3)
    expect(states[2].board).toMatchObject({ 3: { piece: 'p' }, 11: { piece: 'r' } })
    expect(states[1].until).toBe(3000)
    expect(r.adjustIq).not.toHaveBeenCalled()
    advance(3000)
    game.input!('1', { from: 8, to: 24 })
    expect(states[2].board).toMatchObject({ 24: { piece: 'r' } })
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
    expect(race.field[0].strideMs).toBeCloseTo(60 / 1.3)
    expect(race.field[1].strideMs).toBeCloseTo(60 / 1.15)
    expect(race.field[2].strideMs).toBeCloseTo(60)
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
      race.advance(599)
      expect(h.rate).toBe(1)
      race.advance(600)
      expect(h.rate).toBe(wishes.length ? 1.5 : 0.5)
      race.advance(2600)
      expect(h.rate).toBe(1)
      expect(h.distance).toBe(wishes.length ? 26 + 5 * wishes.length : 21)
      expect(vi.mocked(r.adjustIq).mock.calls).toEqual(
        wishes.length
          ? []
          : [
              ['1', -5, 'Banana slip'],
              ['2', -5, 'Banana slip'],
            ],
      )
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
    expect(race.use('0', { nitro: 1 }, 50)).toBe(true)
    race.advance(2050)
    expect(race.field[1]).toMatchObject({ distance: 43, rate: 1, steps: 30 })
    expect(race.use('0', { nitro: 1 }, 2060)).toBe(false)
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
    expect(simulate(1, false)[0].slowdowns).toHaveLength(0)
    const field = simulate(2, false)
    expect(field).toEqual(simulate(2, true))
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
    advance(500)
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
  it('keeps racing after an unpicked horse crosses and reports the winning side once', () => {
    const { r, states, players, winners, advance } = fixture()
    r.options.minigames.horseRace.trackUnits = 4
    const draws = [0, 0.9, 0.25, 0.8, ...Array(12).fill(0.25)]
    r.random = vi.fn(() => draws.shift()!)
    r.result = vi.fn()
    const game = horseRace.start(r)
    game.input!('0', { horse: 4 })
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
    expect(r.random).toHaveBeenCalledTimes(16)
    expect(states[1]).toEqual(states[2])
    expect(r.result).toHaveBeenCalledWith('Symboli Runner won in 0.3s')
    expect(winners).toEqual(['humans'])
    expect(players.map((p) => p.iq)).toEqual([100, 100, 100])
    expect(r.adjustIq).not.toHaveBeenCalled()
  })
  it('charges a losing horse even on a human victory, once for each of its backers', () => {
    const { r, winners, advance } = fixture(4)
    r.options.minigames.horseRace.trackUnits = 4
    const draws = [0, 0.9, 0.6, 0.8]
    r.random = () => draws.shift() ?? 0.25
    const game = horseRace.start(r)
    for (const [id, horse] of [4, 1, 3, 3].entries()) game.input!(String(id), { horse })
    advance(500)
    advance(500)
    expect(winners).toEqual(['humans'])
    expect(vi.mocked(r.adjustIq).mock.calls).toEqual([
      ['2', -5, 'Horse lost'],
      ['3', -5, 'Horse lost'],
    ])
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
    advance(32000)
    expect(states[1].distance).toBe(310) // Two misses cost five strides each.
    expect(winners).toEqual([])
    advance(30700)
    expect(states[0].distance).toBe(640)
    expect(winners).toEqual(['genie'])
    expect(r.result).toHaveBeenCalledWith(expect.stringContaining('Ganonhorse won in 62.7s'))
    for (const id of ['1', '2']) {
      const losses = vi.mocked(r.adjustIq).mock.calls.filter(([pid]) => pid === id)
      expect(losses).toEqual([
        ...Array(4).fill([id, -2, 'Hit a fence']),
        [id, -5, 'Horse lost'],
        [id, -5, 'Last place predicted'],
      ])
    }
  })
  it.each([1, 3, 4])(
    'scores prediction #%i at the finish between strides, including unbacked horses',
    (horse) => {
      const { r, advance, winners } = fixture()
      r.options.minigames.horseRace.trackUnits = 4
      // #1 and #4 have both completed two strides at 240 ms. #4 is further behind.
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
      expect(vi.mocked(r.adjustIq).mock.calls).toEqual([
        ['1', -5, 'Horse lost'],
        ['2', -5, 'Horse lost'],
        ...(horse === 4
          ? [
              ['1', -5, 'Last place predicted'],
              ['2', -5, 'Last place predicted'],
            ]
          : []),
      ])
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
    race.advance(600)
    expect(race.field.map((h) => h.distance)).toEqual([12, 25, 12, 12])
    expect(progressAt(race.field[0], 650, 640)).toBeCloseTo(13 / 640)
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
    const start = contacts[0] * total * 100
    const position = (t: number) => {
      race.advance(t)
      return progressAt(h, t, total) * total
    }
    const before = position(start - 100)
    expect(slowdownAt(h, start - 1)).toBeUndefined()
    const hit = position(start)
    expect(hit - before).toBeCloseTo(1)
    expect(position(start + 500) - hit).toBeCloseTo(2.5)
    expect(slowdownAt(h, start + 999)).toBeDefined()
    expect(position(start + 1000) - hit).toBeCloseTo(5)
    expect(slowdownAt(h, start + 1001)).toBeUndefined()
    expect(position(start + 1100) - hit).toBeCloseTo(6)
    expect(h.slowdowns).toHaveLength(1)
  })
  it('lets a missed hurdle change the winner and the official splits', () => {
    const { r } = fixture()
    r.options.minigames.horseRace.genieLeadPercentPerHuman = 0
    // #1 starts 320 ms faster over eight strides. One miss costs 500 ms.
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
    expect(run(0.49)).toEqual({ horse: 1, times: [63680, 47680, 31680] })
    expect(run(0.5)).toEqual({ horse: 2, times: [64000, 48000, 32000] })
  })
  it('sends a shared slowdown to both backers and clears it after a pause and reconnect', () => {
    const { r, states, advance } = fixture()
    r.random = () => 0.5
    const game = horseRace.start(r)
    game.input!('0', { horse: 4 })
    game.input!('1', { horse: 1 })
    game.input!('2', { horse: 1 })
    advance(10000)
    expect(states[0].slowed).toBe(false)
    expect(states[1]).toMatchObject({ slowed: true, distance: 98 })
    game.paused!(true)
    game.reconnect!('2')
    expect(states[2]).toEqual(states[1])
    game.paused!(false)
    advance(1000)
    expect(states[1]).toMatchObject({ slowed: false, distance: 105 })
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
