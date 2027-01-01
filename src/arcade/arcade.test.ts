import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, Options, PlayerState, Round, Side } from '../types'
import defaults from '../../spec/big-orange-heads-options.json'
import { asyncChess, horseRace } from './index'
import { raceCamera, raceView } from './raceBroadcast'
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
    expect(r.adjustIq).not.toHaveBeenCalled()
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
    expect(r.adjustIq).toHaveBeenCalledWith('1', 5)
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
    expect(players.map((p) => p.iq)).toEqual([100, 100, 100])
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
  it('stacks copies only on the rider who chose them', () => {
    const { r, states, players } = fixture(3)
    players[1].wishIds.push('gallop', 'gallop')
    const game = horseRace.start(r)
    for (let i = 1; i <= 6; i++) game.input!('1', { tap: i, foot: i % 2 ? 'left' : 'right' })
    expect(states[1].distance).toBe(8)
    expect(states[2].distance).toBe(0)
  })
})

it.each([2, 3, 4, 5, 6, 7, 8])('adjusts each Genie benefit for %i players', (count) => {
  const { r, states } = fixture(count)

  asyncChess.start(r).stop!()
  expect(states[0].deadline).toBe((60 - (count - 2) * 2) * 1000)
  horseRace.start(r).stop!()
  expect(states[0].lead).toBe(Math.round((count - 1) * 1.6))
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

it('doubles each Sprint stride and awards Pace Notes only on the twentieth accepted tap', () => {
  const { r, players, states } = fixture()
  r.twist = 'sprint'
  players[1].wishIds = ['pace', 'pace', 'gallop']
  const race = horseRace.start(r)
  for (let i = 1; i <= 21; i++) {
    const tap = { tap: i, foot: i % 2 ? 'left' : 'right' }
    race.input!('1', tap)
    race.input!('1', tap)
  }
  expect(states[1].distance).toBe(48)
  expect(r.adjustIq).toHaveBeenCalledExactlyOnceWith('1', 10)
  race.stop!()
})
