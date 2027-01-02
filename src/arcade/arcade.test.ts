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
import { heat, railAction, slowdownAt, standings } from './raceField'
import { contacts, fences, hurdle } from './raceHurdles'
import { legal, setup, type ChessState } from './chess'
import { catalogFor, eligibleWishes } from '../wishes'
import * as chessSounds from './chessAudio'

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
    genieousness: 0,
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
  afterEach(() => vi.restoreAllMocks())

  function recordAudio() {
    const audio = { play: vi.fn(), silence: vi.fn(), stop: vi.fn() }
    vi.spyOn(chessSounds, 'chessAudio').mockReturnValue(audio)
    return { ...audio, cues: () => audio.play.mock.calls.map(([cue]) => cue) }
  }

  it('plays each movement, check and result cue once', () => {
    checkTimeoutAudio()
    checkKingCaptureAudio()
    checkMoveAudio()
  })

  function checkTimeoutAudio() {
    const audio = recordAudio()
    const { r, advance, states } = fixture()
    const game = asyncChess.start(r)
    advance(0)
    expect(audio.cues()).toEqual([])
    advance(10)
    game.paused!(true)
    game.input!('1', { from: 8, to: 16 })
    game.paused!(false)
    game.reconnect!('1')
    advance(Number(states[0].deadline) - 10010)
    advance(1)
    advance(9999)
    game.paused!(true)
    advance(100)
    expect(audio.cues()).toEqual(['start', 'tenseconds', 'defend'])
    expect(audio.silence).toHaveBeenCalledOnce()
    game.stop!()
    expect(audio.stop).toHaveBeenCalledOnce()
  }

  function checkKingCaptureAudio() {
    const audio = recordAudio()
    const { r, players, advance, winners } = fixture()
    players[1].wishIds = ['rook']
    const game = asyncChess.start(r)
    advance(1)
    game.input!('1', { from: 12, to: 28 })
    game.input!('2', { from: 28, to: 52 }) // Cooling rook
    advance(1500)
    game.input!('2', { from: 28, to: 52 })
    game.reconnect!('2')
    game.input!('0', { from: 48, to: 40 }) // White may ignore check.
    expect(audio.cues()).toEqual(['start', 'human', 'promote', 'capture', 'check', 'genie'])
    expect(winners).toEqual([])
    advance(1500)
    game.input!('1', { from: 52, to: 60 })
    expect(audio.cues().slice(-2)).toEqual(['capture', 'checkmate'])
    expect(winners).toEqual(['humans'])
    game.stop!()
  }

  function checkMoveAudio() {
    const audio = recordAudio()
    const { r, players } = fixture()
    players[1].wishIds = ['orders']
    players[2].wishIds = ['queen', 'trade']
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 16 })
    game.input!('2', { from: 8, to: 16 })
    game.input!('2', { from: 3, to: 11, trade: true })
    expect(audio.cues()).toEqual(['human', 'human', 'illegal', 'human', 'human'])
    game.stop!()
  }

  it('runs both team clocks and renders only while the match is live', () => {
    checkTeamClocks()
    checkDisplayLifetime()
    checkPausedTimeout()
  })

  function checkTeamClocks() {
    const { r, nodes, advance } = fixture(8)
    const byClass = (name: string) => nodes.filter((node) => node.className === name)
    const game = asyncChess.start(r)
    const squares = byClass('ar-square')
    expect(squares).toHaveLength(88)
    expect(squares[87].style.order).toBe('0')
    expect(byClass('ar-rank').map((el) => el.textContent)).toContain('11')
    const clocks = () => byClass('ar-clock').map((node) => node.textContent)
    const initial = clocks()
    expect(initial).toHaveLength(2)
    game.input!('1', { from: 34, to: 42 })
    game.input!('1', { from: 35, to: 43 })
    game.input!('0', { from: 73, to: 65 })
    expect(byClass('ar-notation').map((el) => el.textContent)).toEqual(['c6', 'b3'])
    expect(byClass('ar-notation').map((el) => el.ariaLabel)).toEqual(['Humans · c7 → c6', 'Genie · b2 → b3'])
    advance(1100)
    game.input!('2', { from: 35, to: 43 })
    expect(byClass('ar-move')).toHaveLength(2)
    expect(byClass('ar-elapsed').map((n) => n.textContent)).toEqual(['0.0', '0.0', '1.1'])
    game.input!('3', { from: 36, to: 44 })
    expect(byClass('ar-move')).toHaveLength(3)
    expect(byClass('ar-notation').filter((n) => n.classList.contains('ar-current'))).toHaveLength(1)
    expect(clocks()[0]).not.toBe(initial[0])
    expect(clocks()[0]).toBe(clocks()[1])
    game.stop!()
  }
  function checkDisplayLifetime() {
    const { r, advance } = fixture()
    const now = vi.fn(r.now)
    const phone = asyncChess.controller({
      root: r.screen,
      options: r.options,
      playerId: '1',
      now,
      send: vi.fn(),
    })
    advance(100)
    expect(now).not.toHaveBeenCalled()
    phone.receive!({ board: setup(), side: 'humans', now: 100, until: 0, deadline: 60000, last: [] })
    phone.paused!(true)
    now.mockClear()
    advance(200)
    expect(now).not.toHaveBeenCalled()
    phone.paused!(false)
    now.mockClear()
    advance(300)
    expect(now).toHaveBeenCalledOnce()
    phone.stop!()
    advance(300)
    expect(now).toHaveBeenCalledOnce()
  }

  function chessPhone(playerId: string) {
    const { r, nodes, advance } = fixture()
    const send = vi.fn()
    const phone = asyncChess.controller({
      root: r.screen,
      options: r.options,
      playerId,
      now: r.now,
      send,
    })
    const cells = () => nodes.filter((n) => n.className === 'ar-square')
    const tap = (i: number) => cells()[i].onclick!(null as unknown as PointerEvent)
    return { phone, send, cells, tap, nodes, advance }
  }

  it('keeps phone highlights and move permissions on the host clock', () => {
    const { phone, send, cells, tap, nodes, advance } = chessPhone('1')
    const board = setup(2)
    board[24] = { piece: 'p' }
    board[8] = null
    const frame: ChessState = {
      board,
      side: 'humans',
      now: 850,
      until: 3850,
      moveCooldown: 3000,
      pieceCooldown: 1500,
      deadline: 60000,
      last: [8, 24],
    }
    phone.receive!(frame)
    tap(24)
    const bar = nodes.find((n) => n.className === 'ar-cooldown')!
    const timer = nodes.find((n) => n.className === 'ar-cooldown-time')!
    const fill = nodes.find((n) => n.className === 'cc-progress-bar-complete')!
    expect(timer.textContent).toBe('3.0s')
    expect(bar.ariaValueNow).toBe('100')
    advance(500)
    expect(timer.textContent).toBe('2.5s')
    advance(1000)
    expect(fill.style.transform).toBe('scaleX(0.5)')
    expect(bar.ariaValueNow).toBe('50')
    advance(1460)
    expect(bar.hidden).toBe(false)
    expect(nodes.filter((n) => n.className === 'ar-clock').map((n) => n.textContent)).toEqual([
      '0:57',
      '0:57',
    ])
    expect(cells()[32].classList.contains('ar-legal')).toBe(false)
    tap(32)
    expect(send).toHaveBeenCalledWith({ from: 24, to: 32 })
    phone.receive!({ ...frame, now: 3810, rejected: 'wait' })
    expect(bar.ariaValueNow).toBe('2')
    expect(timer.textContent).toBe('0.1s')
    advance(40)
    expect(cells()[32].classList.contains('ar-legal')).toBe(true)
    expect(bar.hidden).toBe(true)
    tap(32)
    expect(send).toHaveBeenCalledTimes(2)
    phone.stop!()

    // A teammate receives the same position with only the piece wait remaining.
    const teammate = chessPhone('2')
    const shared = board.slice()
    shared[24] = { piece: 'p', readyAt: 1500 }
    teammate.phone.receive!({ ...frame, board: shared, until: 0, moveCooldown: 0 })
    teammate.tap(24)
    teammate.advance(649)
    expect(teammate.cells()[24].classList.contains('ar-cooling')).toBe(true)
    expect(teammate.cells()[32].classList.contains('ar-legal')).toBe(false)
    teammate.advance(1)
    expect(teammate.cells()[24].classList.contains('ar-cooling')).toBe(false)
    expect(teammate.cells()[32].classList.contains('ar-legal')).toBe(true)
    teammate.phone.stop!()
  })

  it('scales round length and move rates for every room size and speed', () => {
    for (const [twist, seats, human, genie] of [
      ['classic', 3, 3000, 3000],
      ['classic', 4, 3000, 2000],
      ['classic', 5, 3000, 1500],
      ['classic', 6, 3000, 1200],
      ['classic', 7, 3000, 1000],
      ['classic', 8, 3500, 1000],
      ['bullet', 3, 1500, 1500],
      ['bullet', 4, 1500, 1000],
      ['bullet', 5, 2000, 1000],
      ['bullet', 6, 2500, 1000],
      ['bullet', 7, 3000, 1000],
      ['bullet', 8, 3500, 1000],
      ['960', 5, 3000, 1500],
      ['shogi', 6, 3000, 1200],
    ] as const) {
      const { r, states, advance, winners } = fixture(seats)
      const game = asyncChess.start({ ...r, twist })
      const end = (120000 - 4000 * (seats - 2)) / (twist === 'bullet' ? 2 : 1)
      const label = twist + ' at ' + seats + ' seats'
      expect(states[0].deadline, label).toBe(end)
      expect(states[1].deadline, label).toBe(end)
      const white = setup(seats - 1).length - 16 + 2 // c-file is occupied on half ranks too.
      const front = white - 40
      game.input!('0', { from: white, to: white - 8 })
      game.input!('1', { from: front, to: front + 8 })
      expect(states[0], label).toMatchObject({ until: genie, moveCooldown: genie })
      expect(states[1], label).toMatchObject({ until: human, moveCooldown: human, pieceCooldown: human / 2 })
      expect(states[2].board).toMatchObject({ [front + 8]: { readyAt: human / 2 } })
      advance(genie - 1)
      game.input!('1', { from: front + 1, to: front + 9 })
      expect(states[1].rejected).toBe('wait')
      game.input!('0', { from: white - 8, to: white - 16 })
      expect(states[0].rejected).toBe('wait')
      advance(1)
      game.input!('0', { from: white - 8, to: white - 16 })
      expect(states[0].last).toEqual([white - 8, white - 16])
      advance(human - genie)
      game.input!('1', { from: front + 8, to: front + 16 })
      expect(states[1].last).toEqual([front + 8, front + 16])

      advance(end - human - 1)
      expect(winners, label).toEqual([])
      advance(1)
      expect(winners, label).toEqual(['genie'])
      game.stop!()
    }

    const { r, states } = fixture(8)
    r.options.minigames.asyncChess.genieSecondsPerExtraHuman = 20
    const game = asyncChess.start({ ...r, twist: 'bullet' })
    expect(states[0].deadline).toBe(30000)
    game.stop!()
  })

  it('keeps personal upgrades separate from shared piece cooldowns', () => {
    checkPersonalCooldown()
    checkAlleyOop()
    checkSharedCooldown()
  })

  function checkPersonalCooldown() {
    const { r, players, states } = fixture(8)
    r.options.minigames.asyncChess.moveCooldownSeconds = 1
    players[0].wishIds = ['quick']
    players[1].wishIds = ['quick']
    const game = asyncChess.start(r)
    game.input!('0', { from: 72, to: 64 })
    game.input!('1', { from: 34, to: 42 })
    expect(states[0].until).toBe(900)
    expect(states[1]).toMatchObject({ until: 3150, pieceCooldown: 1750 })
    game.stop!()
  }

  function checkAlleyOop() {
    const { r, players, states, advance, winners } = fixture()
    players[1].wishIds = ['rook', 'alley']
    const game = asyncChess.start(r)
    game.input!('1', { from: 12, to: 28 })
    advance(1500)
    game.input!('2', { from: 28, to: 52 })
    expect(states[1].until).toBe(0)
    expect(states[1].board).toMatchObject({ 52: { piece: 'r', readyAt: 3000 } })
    game.input!('1', { from: 52, to: 60 })
    expect(states[1].rejected).toBe('wait')
    expect(winners).toEqual([])
    game.input!('1', { from: 11, to: 27 })
    expect(states[1].last).toEqual([11, 27])
    game.stop!()
  }

  function checkSharedCooldown() {
    const { r, players, states, advance, nodes } = fixture(4)
    r.options.minigames.asyncChess.moveCooldownSeconds = 4
    players[1].wishIds = ['quick', 'rook']
    const game = asyncChess.start({ ...r, twist: 'bullet' })
    game.input!('2', { from: 3, to: 11, trade: true })
    expect(states[2].rejected).toBe('changed')
    game.input!('1', { from: 18, to: 26 })
    expect(states[1].until).toBe(1800)
    expect(states[1].moveCooldown).toBe(1800)
    expect(states[2].board).toMatchObject({ 26: { piece: 'r', readyAt: 1000 } })
    game.input!('2', { from: 19, to: 27 })
    expect(states[2].last).toEqual([19, 27])
    const rings = () => nodes.filter((n) => n.classList.contains('ar-cooling'))
    expect(rings()).toHaveLength(2)
    advance(999)
    game.input!('3', { from: 26, to: 34 })
    expect(states[3].rejected).toBe('wait')
    expect(states[3].until).toBe(0)
    advance(1)
    expect(rings()).toHaveLength(0)
    game.input!('3', { from: 26, to: 34 })
    expect(states[3].last).toEqual([26, 34])
    game.stop!()
  }

  it('keeps ranks, movement and promotions legal across variants and extra pawns', () => {
    checkKnightJumps()

    const { players } = fixture()
    const army = (player: PlayerState) =>
      eligibleWishes(asyncChess, player, '0', 2).find((w) => w.id === 'army')
    expect(army(players[0])).toMatchObject({ name: 'An Army of Pawns', rarity: 'legendary' })
    expect(army(players[1])).toBeUndefined()
    players[0].wishIds = ['army']
    expect(army(players[0])).toBeUndefined()

    for (const { id } of asyncChess.twists) {
      for (let seats = 2; seats <= 8; seats++) {
        const humans = seats - 1
        const { r, players, states } = fixture(seats)
        players[0].wishIds = ['army']
        const normal = setup(humans, id, r.random)
        expect(normal.slice(-48, -16)).toEqual(Array(32).fill(null))
        const black = normal
          .slice(0, -48)
          .map((s) => s?.piece)
          .join('')
        expect(black.slice(0, 8)).toBe('pppnnppp')
        expect(black.slice(8)).toBe('p'.repeat(humans === 1 ? 0 : humans * 4))
        if (humans > 1 && humans % 2)
          expect(
            normal
              .slice(-56, -48)
              .map((s) => s?.piece ?? '.')
              .join(''),
          ).toBe('..pppp..')
        expect(normal.filter((s) => s?.piece === 'R')).toHaveLength(2)
        if (seats === 2) continue
        const game = asyncChess.start({ ...r, twist: id })
        const front = normal.length - 16
        const pawns = Array(8).fill({ piece: 'P', opening: true })
        const expected = [...normal.slice(0, front), ...pawns, ...normal.slice(front)]
        expect(states[0].board).toEqual(expected)
        expect(states[1].board).toEqual(expected)
        game.input!('0', { from: front + 8, to: front - 8 })
        expect(states[0].rejected).toBe('changed')
        game.input!('0', { from: front, to: front - 16 })
        expect(states[1].last).toEqual([front, front - 16])
        game.stop!()
      }
    }

    checkVariantMoves()
    checkPromotion()
  })

  function checkKnightJumps() {
    const { r, states, advance } = fixture(4)
    const game = asyncChess.start(r)
    for (const [from, to] of [
      [3, 18],
      [4, 21],
    ]) {
      game.input!('1', { from, to })
      expect(states[1].rejected).toBe('changed')
      game.input!('2', { from: to, to: to + 8 })
      game.input!('1', { from, to })
      expect(states[0].board).toMatchObject({ [from]: null, [to]: { piece: 'n' } })
      advance(3000)
    }
    game.stop!()
  }

  function checkVariantMoves() {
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
  }
  function checkPromotion() {
    const { r, states, players, winners, advance, nodes } = fixture()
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
    expect(states[2].rejected).toBe('wait')
    advance(1500)
    move('2', 24, 32)
    expect(states[2].until).toBe(4500)
    advance(1499)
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
    expect(nodes.filter((n) => n.className === 'ar-notation').at(-1)?.textContent).toBe('bxa1=Q')
    expect(winners).toEqual([])
    for (let from = 56; from < 60; from++) {
      advance(3000)
      move('2', from, from + 1)
    }
    advance(120000)
    expect(winners).toEqual(['humans'])
    expect(nodes.filter((n) => n.className === 'ar-notation').at(-1)?.textContent).toBe('xe1')
    expect(players.map((p) => p.iq)).toEqual([100, 100, 0])
    expect(vi.mocked(r.adjustIq).mock.calls).toEqual([
      ['1', 1, 'Pieces Captured'],
      ['1', 1, 'Pieces Captured'],
    ])
    game.stop!()
  }

  it('marches one eligible neighbor with a single tie break', () => {
    const { players } = fixture()
    const orders = (player: PlayerState) =>
      eligibleWishes(asyncChess, player, '0', 2).find((w) => w.id === 'orders')
    expect(orders(players[0])).toBeUndefined()
    players[1].wishIds = ['march']
    expect(orders(players[1])).toMatchObject({ name: 'Marching Orders', rarity: 'legendary' })
    players[1].wishIds.push('orders')
    expect(orders(players[1])).toBeUndefined()

    for (const [roll, neighbor, stationary, label] of [
      [0, 10, 12, 'c6'],
      [0.99, 12, 10, 'e6'],
    ] as const) {
      const { r, players, states, advance, nodes } = fixture()
      r.random = vi.fn(() => roll)
      players[1].wishIds = ['orders', 'rook', 'march']
      const game = asyncChess.start(r)
      game.input!('1', { from: 11, to: 19 })
      const last = [11, 19, neighbor, neighbor + 8]
      expect(states[1].until).toBe(2550)
      expect(states[2].last).toEqual(last)
      expect(states[0].board).toMatchObject({
        11: null,
        19: { piece: 'r', readyAt: 1500 },
        [neighbor]: null,
        [neighbor + 8]: { piece: 'p', readyAt: 1500 },
        [stationary]: { piece: 'p', opening: true },
      })
      expect(nodes.filter((n) => n.classList.contains('ar-arrived'))).toHaveLength(2)
      expect(nodes.filter((n) => n.className === 'ar-notation').map((n) => n.textContent)).toEqual([
        'd6=R + ' + label,
      ])
      game.input!('1', { from: 14, to: 22 })
      expect(states[1].rejected).toBe('wait')
      game.reconnect!('1')
      expect(states[1].last).toEqual(last)
      expect(r.random).toHaveBeenCalledTimes(1)
      game.input!('2', { from: neighbor + 8, to: neighbor + 16 })
      expect(states[2].rejected).toBe('wait')
      advance(1500)
      game.input!('2', { from: neighbor + 8, to: neighbor + 24 })
      expect(states[2].rejected).toBe('changed')
      game.stop!()
    }

    checkWrappedMarch()
    checkBlockedMarch()
    checkSingleMarch()
  })

  function checkWrappedMarch() {
    for (const wrap of [false, true]) {
      const { r, players, states } = fixture()
      r.random = vi.fn(() => 0)
      players[1].wishIds = wrap ? ['orders', 'flat'] : ['orders']
      const game = asyncChess.start(r)
      game.input!('1', { from: 8, to: 16 })
      expect(states[1].last).toEqual(wrap ? [8, 16, 15, 23] : [8, 16, 9, 17])
      expect(r.random).toHaveBeenCalledTimes(wrap ? 1 : 0)
      game.stop!()
    }
  }

  function checkBlockedMarch() {
    const { r, players, states, advance } = fixture(4)
    players[1].wishIds = ['orders']
    const game = asyncChess.start(r)
    game.input!('2', { from: 19, to: 27 })
    game.input!('1', { from: 11, to: 19 })
    expect(states[1].last).toEqual([11, 19])
    advance(3000)
    game.input!('3', { from: 20, to: 28 })
    game.input!('1', { from: 27, to: 35 })
    expect(states[1].last).toEqual([27, 35])
    expect(states[1].board).toMatchObject({ 28: { piece: 'p', readyAt: 4500 } })
    game.stop!()
  }

  function checkSingleMarch() {
    const { r, players, states, advance } = fixture()
    players[1].wishIds = ['orders', 'reckless']
    players[1].iq = 30
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 24 })
    expect(states[1].last).toEqual([8, 24])
    game.input!('2', { from: 9, to: 25 })
    game.input!('0', { from: 48, to: 32 })
    advance(3000)
    game.input!('1', { from: 24, to: 32 })
    expect(states[1].last).toEqual([24, 32])
    expect(states[1].board).toMatchObject({ 25: { piece: 'p' }, 33: null })
    game.stop!()
  }

  it('tracks ownership, promotion credit and loss across teammates', () => {
    checkNeighborPromotion()
    checkGroupProject()
    checkCaptureCost()
    checkCopiedKnight()
  })

  function checkNeighborPromotion() {
    const { r, players, states, advance } = fixture(4)
    players[1].wishIds = ['orders', 'project']
    const game = asyncChess.start(r)
    game.input!('1', { from: 18, to: 34 })
    game.input!('2', { from: 19, to: 27 })
    advance(1500)
    game.input!('3', { from: 27, to: 35 })
    advance(1500)
    game.input!('1', { from: 34, to: 42 })
    expect(states[1].last).toEqual([34, 42, 35, 43])
    expect(states[2].board).toMatchObject({ 43: { piece: 'q', readyAt: 4500 } })
    game.stop!()
  }

  function checkGroupProject() {
    const { r, players, states, advance } = fixture(4)
    for (const n of [2, 3])
      expect(eligibleWishes(asyncChess, players[1], '0', n).some((w) => w.id === 'project')).toBe(n === 3)
    players[1].wishIds = ['project']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 18, 26)
    advance(1500)
    move('2', 26, 34)
    advance(1500)
    move('1', 34, 42)
    expect(states[1].board).toMatchObject({ 42: { piece: 'p' } })
    advance(1500)
    move('3', 42, 50)
    expect(states[1].board).toMatchObject({ 50: { piece: 'p' } })
    expect(states[1].project).toContain(50)
    advance(1500)
    move('1', 50, 59)
    expect(states[1].board).toMatchObject({ 59: { piece: 'q' } })
    expect(states[2].project).toBeUndefined()
    game.stop!()
  }

  function checkCaptureCost() {
    const { r, players, states, advance } = fixture()
    players[2].wishIds = ['reckless']
    players[2].iq = 40
    const game = asyncChess.start(r)
    game.input!('1', { from: 8, to: 24 })
    advance(1500)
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
  }
  function checkCopiedKnight() {
    const { r, players, states, advance } = fixture()
    players[1].wishIds = ['theft']
    const game = asyncChess.start(r)
    game.input!('1', { from: 9, to: 25 })
    game.input!('0', { from: 57, to: 42 })
    advance(3000)
    game.input!('1', { from: 25, to: 33 })
    advance(3000)
    game.input!('1', { from: 33, to: 42 })
    expect(states[0].board).toMatchObject({ 42: { piece: 'n', stolen: true } })
    advance(1500)
    game.input!('2', { from: 42, to: 27 })
    game.reconnect!('1')
    expect(states[1].board).toMatchObject({ 27: { piece: 'n', stolen: true }, 42: null })
    game.stop!()
  }

  it('resolves captures and trades around blockers, guards and cooldowns', () => {
    checkWrapRoutes()
    checkGuardCapture()
    checkCoolingCapture()

    const { r, states, players, advance } = fixture()
    const offered = (...wishIds: string[]) =>
      eligibleWishes(asyncChess, { ...players[1], wishIds }, '0', 3).find((w) => w.id === 'trade')?.rarity
    expect(offered()).toBeUndefined()
    expect(offered('mitosis', 'alley')).toBeUndefined()
    for (const id of ['rook', 'queen', 'theft', 'project']) {
      expect(offered(id)).toBe('rare')
      expect(offered(id, 'trade')).toBeUndefined()
    }

    players[1].wishIds = ['rook', 'trade', 'study', 'march']
    players[2].wishIds = ['queen', 'trade']
    const game = asyncChess.start(r)
    const swap = (id: string, from: number, to: number) => game.input!(id, { from, to, trade: true })
    swap('1', 3, 14)
    swap('1', 7, 8)
    game.input!('1', { from: 3, to: 11 })
    expect(states[1].last).toEqual([])
    swap('1', 11, 3)
    expect(states[2].board).toMatchObject({
      3: { piece: 'p', readyAt: 1500 },
      11: { piece: 'n', readyAt: 1500 },
    })
    swap('2', 2, 3)
    expect(states[2].rejected).toBe('wait')
    swap('2', 11, 10)
    expect(states[2].rejected).toBe('wait')
    expect(states[1].until).toBe(3000)
    expect(r.adjustIq).not.toHaveBeenCalled()
    advance(3000)
    game.input!('1', { from: 8, to: 24 })
    game.input!('2', { from: 9, to: 17 })
    advance(3000)
    swap('2', 17, 24)
    expect(states[2].board).toMatchObject({ 17: { piece: 'r' }, 24: { piece: 'p' } })
    game.stop!()
  })

  function checkWrapRoutes() {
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
  }

  function checkGuardCapture() {
    const { r, players, states, winners, advance } = fixture(4)
    const audio = recordAudio()
    players[0].wishIds = ['guard']
    players[1].wishIds = ['rook']
    const game = asyncChess.start(r)
    const move = (id: string, from: number, to: number) => game.input!(id, { from, to })
    move('1', 20, 36)
    advance(1500)
    move('2', 36, 60)
    expect(states[3].guard).toBe(59)
    advance(1500)
    move('3', 60, 68)
    expect(states[3].board).toMatchObject({ 59: { piece: 'r' }, 60: null, 68: { piece: 'K' } })
    expect(states[0].guard).toBeUndefined()
    expect(audio.cues().at(-1)).toBe('guard')
    expect(audio.cues()).not.toContain('checkmate')
    expect(winners).toEqual([])
    advance(3000)
    move('1', 59, 60)
    advance(1500)
    move('2', 60, 68)
    expect(winners).toEqual(['humans'])
    game.stop!()
  }

  function checkCoolingCapture() {
    const { r, advance, states, nodes } = fixture()
    const game = asyncChess.start(r)
    game.input!('0', { from: 49, to: 33 })
    game.input!('1', { from: 8, to: 16 })
    advance(3000)
    game.input!('1', { from: 16, to: 24 })
    game.input!('0', { from: 33, to: 24 })
    expect(states[0].board).toMatchObject({ 24: { piece: 'P' } })
    expect(nodes.some((n) => n.classList.contains('ar-cooling'))).toBe(false)
    game.stop!()
  }
  function checkPausedTimeout() {
    const { r, states, advance, winners, nodes } = fixture(2)
    const game = asyncChess.start(r)
    game.paused!(true)
    game.input!('1', { from: 8, to: 24 })
    expect(states[1].last).toEqual([])
    game.paused!(false)
    advance(120000)
    expect(winners).toEqual(['genie'])
    expect(nodes.filter((n) => n.className === 'ar-clock').map((n) => n.textContent)).toEqual([
      '0:00',
      '0:00',
    ])
    expect(nodes.some((n) => n.className === 'ar-win')).toBe(true)
    expect(nodes.filter((n) => n.className === 'ar-loss')).toHaveLength(2)
  }
})

describe('Playing the Ponies', () => {
  it('keeps track, hurdles, sprites and camera aligned throughout a lap', () => {
    checkLap()
    checkRails()
    checkSpriteHeading()
    checkCamera()
  })

  function checkLap() {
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
  }
  function checkRails() {
    expect(fences).toHaveLength(4)
    for (const [i, fence] of fences.entries()) {
      expect(fence).toBeGreaterThan((fences[i - 1] ?? 0) + 84 / lap)
      expect(fence).toBeLessThan(1 - 42 / lap)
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
    expect(hurdle(0, 'miss')).toEqual({ jump: 0, impact: 0 })
    expect(hurdle(0, 'jump')).toMatchObject({ jump: 25, impact: 0 })
    expect(hurdle(0, 'smash').jump).toBe(0)
    expect(hurdle(0, 'smash').impact).toBeGreaterThan(0)
    expect(hurdle(-50, 'smash').impact).toBe(0)
    expect(hurdle(50, 'smash').impact).toBe(1)
    expect(hurdle(50, 'jump').jump).toBe(0)
  }
  function checkSpriteHeading() {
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
      expect(raceView(angle, 2)).toEqual({ row, mirror, facing: angle })
      expect(raceView(angle, 8)).toEqual({ row: row * 4, mirror, facing: angle })
    }
    // Epona holds each heading until the midpoint between adjacent views.
    for (let i = 0; i < 8; i++) {
      const turn = ((i + 0.5) * Math.PI) / 4
      expect(raceView(turn - 0.001, 2).facing).toBe((i * Math.PI) / 4)
      expect(raceView(turn + 0.001, 2).facing).toBe(((i + 1) * Math.PI) / 4)
    }
    const poses = new Set(
      Array.from({ length: 32 }, (_, i) => JSON.stringify(raceView((i * Math.PI) / 16, 8))),
    )
    expect(poses.size).toBe(32)
  }
  function checkCamera() {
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
  }
  it('applies shared horse bonuses and lays out extra hurdles before the race', () => {
    const { r, players } = fixture()
    const human = players[1]
    const offer = () => eligibleWishes(horseRace, human, '0', 2).find((w) => w.id === 'jump')?.text
    expect(offer()).toBe('Jump chance: 50% → 75%.')
    human.wishIds.push('jump')
    expect(offer()).toBe('Jump chance: 75% → 100%.')
    human.wishIds.push('jump')
    expect(offer()).toBe('Jump chance: 100% (max).')
    expect(catalogFor(horseRace, human, '0').find((w) => w.id === 'jump')?.text).toBe(
      'Jump chance: 50% → 100%.',
    )

    players[1].wishIds = ['jump', 'speed', 'speed']
    players[2].wishIds = ['jump', 'jump', 'speed']
    players[0].wishIds = ['speed']
    const draws = [0, 0, 0, 0, 0.749, 0.75, 0.999, 0.8]
    r.random = () => draws.shift() ?? 0.5
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    expect(race.field[0].jumps).toEqual([true, true, true, true])
    expect(race.field[0].strideMs).toBeCloseTo(40 / 1.3)
    expect(race.field[1].strideMs).toBeCloseTo(40 / 1.15)
    expect(race.field[2].strideMs).toBeCloseTo(40)
    expect(race.field[2].jumps).toEqual([false, false, false, false])

    checkExtraHurdles()
  })

  it('applies boosts and items without changing the stride clock or rerolling jumps', () => {
    checkPaceChanges()
    checkSprint()
    checkPrivateItems()
    checkPeelContact()
    checkHurdleSmash()
    checkBoostTiming()
  })

  function checkPrivateItems() {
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
  }
  function checkPeelContact() {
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
  }
  function checkHurdleSmash() {
    const { r, players } = fixture()
    r.options.minigames.horseRace.trackUnits = 100
    r.random = () => 0.5
    players[1].wishIds = ['nitro']
    const race = heat(
      r,
      new Map([
        ['0', 2],
        ['1', 1],
        ['2', 1],
      ]),
    )
    const horse = race.field[0]
    expect(race.use('1', { nitro: 1 }, 0)).toBe(true)
    race.advance(2000)
    expect(horse.rails.map((hit) => hit.action)).toEqual(['smash', 'smash'])
    expect(horse.slowdowns).toHaveLength(0)
    expect(r.adjustIq).not.toHaveBeenCalled()
    expect(railAction(horse, 0, 2000)).toBe('smash')
    race.advance(3000)
    expect(horse.rails[2].action).toBe('miss')
    expect(slowdownAt(horse, 3000)?.cause).toBe('hurdle')
    expect(vi.mocked(r.adjustIq).mock.calls).toEqual([
      ['1', -2, 'Hit a fence'],
      ['2', -2, 'Hit a fence'],
    ])
  }
  function checkBoostTiming() {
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
  }
  it('rolls each rail once and applies the slowdown to shared horses and final splits', () => {
    checkRailShock()
    checkJumpRolls()
    checkContactPace()
    checkFinishSplits()
    checkSharedSlowdown()
  })

  function checkRailShock() {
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
      { start: field[1].rails[0].at, end: field[1].rails[0].at + 1000, cause: 'shock' },
    ])
    expect(field[1].slowdowns).toHaveLength(0)
    expect(field[3].slowdowns).toEqual(field[0].slowdowns)
  }
  it('locks private picks before racing and settles exact ties', () => {
    checkPrivatePicks()
    checkLastPlaceTie()
    checkWinningTie()
  })

  function checkPrivatePicks() {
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
  }
  it('scores every backer and last-place prediction including unpicked horses', () => {
    // #2 trails the field in the first race. Only regular horses count for predictions.
    for (const horse of [3, 4]) checkPrediction(horse, 'humans')
    // #1 and #4 completed three strides at 160 ms, but #4 is further behind.
    for (const horse of [1, 3, 4]) checkPrediction(horse, 'genie')
    checkLosingBackers()
  })

  function checkPrediction(horse: number, winner: Side) {
    const { r, states, winners, advance } = fixture()
    r.options.minigames.horseRace.trackUnits = 4
    const shared = winner === 'humans'
    const paces = shared ? [0, 0.9, 0.25, 0.8] : [0.5, 0, 0.25, 0.6]
    const draws = [...paces, ...Array(12).fill(0.25)]
    r.random = vi.fn(() => draws.shift()!)
    r.result = vi.fn()
    const game = horseRace.start(r)
    game.input!('0', { horse })
    game.input!('1', { horse: shared ? 3 : 1 })
    game.input!('2', { horse: 3 })
    if (shared) {
      advance(170)
      expect(winners).toEqual([])
      expect(states[1]).toMatchObject({ distance: 3, place: 2 })
      game.paused!(true)
      game.input!('2', { horse: 1 })
      game.paused!(false)
      advance(15)
      game.reconnect!('0')
      advance(20000)

      expect(states[1]).toEqual(states[2])
      expect(r.result).toHaveBeenCalledWith(
        'Symboli Runner won in 0.2s' + (horse === 4 ? ' · Last place predicted! Humans lose 5 IQ.' : ''),
      )
    } else {
      advance(5000)
      advance(5000)
    }
    expect(r.random).toHaveBeenCalledTimes(16)
    expect(winners).toEqual([winner])
    const penalties = (reason: string) => ['1', '2'].map((id) => [id, -5, reason])
    expect(vi.mocked(r.adjustIq).mock.calls, winner + ' win, prediction ' + horse).toEqual([
      ...(shared ? [] : penalties('Horse lost')),
      ...(horse === 4 ? penalties('Last place predicted') : []),
    ])
    game.stop!()
  }

  function checkLosingBackers() {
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
      ['1', -5, 'Last place predicted'],
      ['2', -5, 'Last place predicted'],
      ['3', -5, 'Last place predicted'],
    ])
  }
  function checkLastPlaceTie() {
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
    for (const id of ['1', '2']) {
      const losses = vi.mocked(r.adjustIq).mock.calls.filter(([pid]) => pid === id)
      expect(losses).toEqual([
        ...Array(4).fill([id, -2, 'Hit a fence']),
        [id, -5, 'Horse lost'],
        [id, -5, 'Last place predicted'],
      ])
    }
  }
  function checkPaceChanges() {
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
          .find((h) => h.backers.length),
      ).toBe(winner)
      return { field: race.field, times: race.times, n, winner }
    }
    expect(simulate([])).toEqual(simulate(Array.from({ length: 8000 }, (_, i) => i * 10)))
  }
  function checkSprint() {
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
  }
  function checkJumpRolls() {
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
  }
  function checkContactPace() {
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
  }
  function checkFinishSplits() {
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
  }
  function checkSharedSlowdown() {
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
  }
  function checkWinningTie() {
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
  }
  function checkExtraHurdles() {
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
  }
})

it('validates tuning keys and scales both Genie benefits by seat count', () => {
  for (const count of [2, 3, 4, 5, 6, 7, 8] as const) {
    const { r, states } = fixture(count)

    asyncChess.start(r).stop!()
    expect(states[0].deadline).toBe((120 - (count - 2) * 4) * 1000)
    const race = heat(r, new Map([['0', 2]]))
    expect(race.field[1].lead).toBe(Math.round(((count - 1) * 640) / 100))
  }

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
