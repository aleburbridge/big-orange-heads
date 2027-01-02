import { roundTrack } from '../roundTrack'
import './chess.css'
import { chessAudio } from './chessAudio'
import { chessModel } from './chessModels'
import { copies, once, penaltyWish, pick, wish } from '../wishes'
import type { Game, Round, RoundPlayer, Phone, Options, Side } from '../types'
import { element, photo, side, requireValue, record, setText } from './shared'

type Square = { piece: string; opening?: boolean; readyAt?: number; stolen?: boolean }
type MoveRules = { straight?: boolean; wrap?: boolean; trade?: boolean }
type Board = (Square | null)[]
export type ChessState = {
  board: Board
  side: Side
  until: number
  moveCooldown: number
  pieceCooldown: number
  deadline: number
  last: number[]
  now: number
  moves?: MoveRules
  project?: number[]
  guard?: number
  rejected?: 'wait' | 'changed'
}
const generalModels: Record<string, string> = { G: 'B', S: 'N', g: 'b', s: 'n' }

const pieces: Record<string, string> = {
  p: 'Black pawn',
  r: 'Black rook',
  q: 'Black queen',
  n: 'Black knight',
  b: 'Black bishop',
  g: 'Black Gold general',
  s: 'Black Silver general',
  P: 'White pawn',
  N: 'Knight',
  B: 'Bishop',
  Q: 'White queen',
  K: 'King',
  R: 'White rook',
  G: 'Gold general',
  S: 'Silver general',
}
function coord(i: number, board: Board) {
  return 'abcdefgh'[i % 8] + (board.length / 8 - Math.floor(i / 8))
}
export function owner(s: Square) {
  return s.piece === s.piece.toLowerCase() ? 'humans' : 'genie'
}

export function cooling(square: Square | null, now: number) {
  return (square?.readyAt ?? 0) > now
}

function shuffledRank(random: () => number) {
  const rank = Array(8).fill('')
  const place = (options: number[], piece: string) => {
    rank[options[Math.floor(random() * options.length)]] = piece
  }
  const empty = () => rank.flatMap((v, i) => (v ? [] : [i]))
  place([0, 2, 4, 6], 'B')
  place([1, 3, 5, 7], 'B')
  for (const piece of 'QNN') place(empty(), piece)
  empty().forEach((n, i) => (rank[n] = 'RKR'[i]))
  return rank.join('')
}
export function setup(humans = 1, twist = 'classic', random = Math.random, army = false): Board {
  // Two humans start with two full ranks. A half rank occupies files c through f.
  const pawns = 'p'.repeat(8 * Math.floor(humans / 2))
  const front = humans > 1 && humans % 2 ? '..pppp..' : ''
  const black = 'pppnnppp' + pawns + front
  const ranks = (humans === 1 ? '........' : '') + black + '.'.repeat(4 * 8)
  const rank = twist === '960' ? shuffledRank(random) : twist === 'shogi' ? 'RSGQKGSR' : 'RNBQKBNR'
  const white = 'P'.repeat(army ? 16 : 8) + rank
  return Array.from(ranks + white, (piece) => (piece === '.' ? null : { piece, opening: true }))
}

// Check is a warning only. Capturing the king wins. There is no castling or en passant.
export function legal(board: Board, from: number, to: number, moves: MoveRules = {}) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from >= board.length ||
    to >= board.length
  )
    return false
  const unit = board[from],
    target = board[to]
  if (!unit || (target && owner(unit) === owner(target))) return false
  const dx = (to % 8) - (from % 8),
    row = Math.floor(from / 8)
  const dy = Math.floor(to / 8) - row
  const opening = unit.opening
  const forward = owner(unit) === 'humans' ? 1 : -1
  const kind = unit.piece.toUpperCase()
  const y = Math.abs(dy)
  if (path(dx)) return true
  if (!moves.wrap || forward !== 1) return false
  // Sliding diagonals on tall boards can cross more than one seam.
  for (let shift = 8; shift <= Math.max(7, y) + Math.abs(dx); shift += 8) {
    if (path(dx + shift) || path(dx - shift)) return true
  }
  return false
  function path(dx: number): boolean {
    const x = Math.abs(dx)
    switch (kind) {
      case 'P': {
        if (target) return dy === forward && (x === 1 || (x === 0 && forward === 1 && !!moves.straight))
        return !dx && (dy === forward || (dy === 2 * forward && !!opening && !board[from + 8 * forward]))
      }
      case 'S':
        return (x === 1 && y === 1) || (!dx && dy === forward)
      case 'G':
        return Math.max(x, y) === 1 && !(dy === -forward && x === 1)
      case 'K':
        return Math.max(x, y) === 1
      case 'N':
        return x * y === 2
      case 'Q':
      case 'B':
      case 'R': {
        if (kind === 'B' && x !== y) return false
        if (kind === 'R' && x && y) return false
        if (x && y && x !== y) return false
        if (!y && x >= 8) return false
        for (let n = 1; n < Math.max(x, y); n++) {
          const file = (from + board.length + n * Math.sign(dx)) % 8
          if (board[(row + n * Math.sign(dy)) * 8 + file]) return false
        }
        return true
      }
      default:
        return false
    }
  }
}

export function canTrade(board: Board, from: number, to: number, moves?: MoveRules) {
  const a = board[from],
    b = board[to]
  return !!(
    moves?.trade &&
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    a &&
    b &&
    owner(a) === 'humans' &&
    owner(b) === 'humans' &&
    adjacent(from, to, moves.wrap)
  )
}

export function canMoveBlack(board: Board, moves: MoveRules = {}) {
  // Temporary waits never count as a blocked position.
  return board.some(
    (s, from) =>
      s &&
      owner(s) === 'humans' &&
      board.some((_, to) => legal(board, from, to, moves) || canTrade(board, from, to, moves)),
  )
}

// Marching Orders only considers pawns alongside the starting square.
function marchingPawn(
  board: Board,
  from: number,
  now: number,
  wrap: boolean,
  random: () => number,
): number | undefined {
  const file = from % 8
  const neighbors = [file - 1, file + 1]
    .filter((f) => wrap || (f >= 0 && f < 8))
    .map((f) => from - file + ((f + 8) % 8))
    .filter((i) => board[i]?.piece === 'p' && !cooling(board[i], now) && !board[i + 8])
  return neighbors.length === 2 ? neighbors[Math.floor(random() * 2)] : neighbors[0]
}

function adjacent(a: number, b: number, wrap = false) {
  const files = Math.abs((a % 8) - (b % 8))
  return (
    Math.max(wrap ? Math.min(files, 8 - files) : files, Math.abs(Math.floor(a / 8) - Math.floor(b / 8))) === 1
  )
}

export function bodyguard(board: Board) {
  const king = board.findIndex((s) => s?.piece === 'K')
  if (king < 0) return
  let guard: number | undefined
  for (const [i, s] of board.entries()) {
    if (!s || owner(s) !== 'genie' || !adjacent(king, i)) continue
    if (s.piece === 'P') return i
    guard ??= i
  }
  return guard
}

const generals: Record<string, string> = { S: '銀', G: '金' }
const figurines: Record<string, string> = {
  P: '\ue907',
  R: '\ue90b',
  N: '\ue905',
  B: '\ue900',
  Q: '\ue909',
  K: '\ue903',
  p: '\ue908',
  r: '\ue90c',
  n: '\ue906',
  b: '\ue901',
  q: '\ue90a',
}

// Character assignments in the supplied Chess V3 icon font.
const glyph = {
  crown: '\u1f32',
  flag: 'Y',
}

function clockText(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function grid(parent: HTMLElement, tap?: (square: number) => void) {
  const white = teamRow(parent, 'genie', 'Genie')
  const board = element(parent, 'div', 'ar-board')
  const black = teamRow(parent, 'human', 'Humans')
  const cells: { cell: HTMLElement; piece: HTMLElement; code?: string }[] = []
  function showPiece(entry: (typeof cells)[number], rotating: boolean) {
    const { piece, code = '' } = entry
    const general = generals[code.toUpperCase()]
    piece.classList.toggle('ar-model', false)
    piece.classList.toggle('ar-fallback', !!code && !general)
    piece.textContent = general ?? figurines[code] ?? ''
    if (!code || typeof Image === 'undefined' || !Image.prototype.decode) return
    void chessModel(generalModels[code] ?? code, rotating).then((image) => {
      if (!image || entry.code !== code || piece.classList.contains('ar-turning') !== rotating) return
      piece.style.setProperty('--model', image)
      piece.classList.toggle('ar-model', true)
      piece.classList.toggle('ar-fallback', false)
      piece.textContent = general ?? ''
    })
  }
  const rings = new Map<HTMLElement, number>()
  let previousMove: number[] | undefined
  function add(i: number, squares: Board, flipped: boolean) {
    const cell = element(board, tap ? 'button' : 'div', 'ar-square')
    const position = flipped ? squares.length - 1 - i : i
    cell.style.order = String(position)
    cell.classList.toggle('ar-dark', !!((i + Math.floor(i / 8)) % 2))
    const name = coord(i, squares)
    if (position % 8 === 0) element(cell, 'span', 'ar-rank', name.slice(1))
    if (position >= squares.length - 8) element(cell, 'span', 'ar-file', name[0])
    const piece = element(cell, 'span', 'ar-piece')
    if (tap) cell.onclick = () => tap(i)
    cells.push({ cell, piece })
  }
  function updateRings(now: number, duration: number) {
    let expired = false
    for (const [cell, end] of rings) {
      if (now >= end) {
        rings.delete(cell)
        cell.classList.toggle('ar-cooling', false)
        cell.ariaDescription = null
        expired = true
      } else {
        cell.style.setProperty('--cooldown-left', Math.min(1, (end - now) / duration) + 'turn')
      }
    }
    return expired
  }
  function draw(
    state: Pick<ChessState, 'board' | 'last' | 'moves' | 'guard' | 'side' | 'pieceCooldown'>,
    now: number,
    selected = -1,
    ready = true,
    trading = false,
  ) {
    const flipped = state.side === 'humans'
    if (!cells.length) {
      parent.classList.toggle('ar-white-view', !flipped)
      board.style.setProperty('--ranks', String(state.board.length / 8))
      while (cells.length < state.board.length) add(cells.length, state.board, flipped)
    }
    const showMoves = ready && selected >= 0 && !cooling(state.board[selected], now)
    rings.clear()
    for (const [i, entry] of cells.entries()) {
      const { cell, piece } = entry
      const square = state.board[i]
      const end = square?.readyAt ?? 0
      const waiting = end > now
      if (waiting) rings.set(cell, end)
      cell.classList.toggle('ar-cooling', waiting)
      const description = waiting ? 'Piece cooling down' : null
      if (cell.ariaDescription !== description) cell.ariaDescription = description
      const code = square?.piece ?? ''
      const label =
        coord(i, state.board) + ' ' + (pieces[code] ?? 'empty') + (square?.stolen ? ' · Identity Theft' : '')
      if (cell.ariaLabel !== label) {
        const rotating = !!square && (owner(square) === 'genie' || !!square.stolen)
        if (rotating && !piece.classList.contains('ar-turning'))
          piece.style.setProperty('--phase', -now + 'ms')
        piece.classList.toggle('ar-turning', rotating)
        entry.code = code
        showPiece(entry, rotating)
        cell.classList.toggle('ar-occupied', !!code)
        cell.classList.toggle('ar-white', !!square && owner(square) === 'genie')
        cell.ariaLabel = label
      }
      // Animate the piece only. The underlying tap targets never move.
      if (previousMove && previousMove !== state.last) {
        // Each pair in last is one source and destination from the same turn.
        const index = state.last.indexOf(i)
        const arrived =
          index % 2 === 1 && (previousMove[index] !== i || previousMove[index - 1] !== state.last[index - 1])
        piece.classList.toggle('ar-arrived', arrived)
        if (arrived) {
          const from = state.last[index - 1]
          const to = i
          const step = flipped ? -100 : 100
          piece.style.setProperty('--dx', ((from % 8) - (to % 8)) * step + '%')
          piece.style.setProperty('--dy', (Math.floor(from / 8) - Math.floor(to / 8)) * step + '%')
        }
      }
      cell.classList.toggle('ar-guard', state.guard === i)
      cell.classList.toggle('ar-last', state.last.includes(i))
      cell.classList.toggle('ar-source', i === selected)
      if (tap && cell.ariaPressed !== String(i === selected)) cell.ariaPressed = String(i === selected)
      cell.classList.toggle(
        'ar-legal',
        showMoves &&
          !(trading && waiting) &&
          (trading ? canTrade : legal)(state.board, selected, i, state.moves),
      )
    }
    previousMove = state.last
    updateRings(now, state.pieceCooldown)
  }
  function result(winner: Side, squares: Board, to: number) {
    for (const cell of rings.keys()) {
      cell.classList.toggle('ar-cooling', false)
      cell.ariaDescription = null
    }
    rings.clear()
    parent.classList.toggle('ar-finished', true)
    const genieWon = winner === 'genie'
    badge(white.avatar, genieWon)
    badge(black.avatar, !genieWon)
    // Black has no king. Mark the capturing piece or a surviving attacker.
    const king = squares.findIndex((s) => s?.piece === 'K')
    const attacker =
      squares[to] && owner(squares[to]) === 'humans'
        ? to
        : squares.findIndex((s) => s && owner(s) === 'humans')
    if (king >= 0) badge(cells[king].cell, genieWon)
    if (attacker >= 0) badge(cells[attacker].cell, !genieWon)
  }
  function time(ms: number) {
    const value = clockText(ms)
    if (black.clock.textContent !== value) black.clock.textContent = white.clock.textContent = value
  }
  function capture(team: Side, taken: Square) {
    const { captures } = team === 'genie' ? white : black
    element(captures, 'span', 'ar-glyph', figurines[taken.piece] ?? taken.piece).ariaLabel =
      pieces[taken.piece]
  }
  return { draw, time, result, capture, updateRings }
}

function badge(parent: HTMLElement, won: boolean) {
  const mark = element(parent, 'span', won ? 'ar-win' : 'ar-loss', won ? glyph.crown : glyph.flag)
  mark.ariaLabel = won ? 'Winner' : 'Defeated'
}

function teamRow(parent: HTMLElement, icon: string, name: string) {
  const row = element(parent, 'div', 'ar-team')
  const content = element(row, 'div', 'player-playerContent')
  const avatar = photo(content, icon, 'ar-avatar')
  const tagline = element(content, 'div', 'player-tagline')
  element(tagline, 'b', '', name)
  const captures = element(tagline, 'div', 'ar-captures')
  const timer = element(row, 'div', 'clock-component')
  const clock = element(timer, 'span', 'ar-clock')
  clock.role = 'timer'
  return { avatar, clock, captures }
}

function movePanel(table: HTMLElement, twist: string, duration: number) {
  const strip = element(table, 'div', 'ar-strip')
  const heading = element(strip, 'div', 'ar-opening')
  element(heading, 'b', '', 'Async Chess')
  element(heading, 'span', '', twist + ' · ' + clockText(duration))
  const log = element(strip, 'div', 'ar-moves')
  log.role = 'log'
  log.ariaLabel = 'Moves'
  element(strip, 'div', 'ar-rule', 'Black wins by capturing the white king.')

  let moveNumber = 0,
    row: HTMLElement | undefined,
    selected: HTMLElement | undefined
  const previous = { genie: 0, humans: 0 }
  return (piece: Square, notation: string, detail: string, now: number) => {
    const team = owner(piece)
    const black = team === 'humans'
    // Only consecutive White → Black moves share a row in an asynchronous game.
    if (!row || !black) {
      row = element(log, 'div', 'ar-move')
      element(row, 'span', 'ar-number', ++moveNumber + '.')
    }
    selected?.classList.toggle('ar-current', false)
    const node = element(row, 'b', 'ar-notation', notation)
    node.ariaLabel = (black ? 'Humans' : 'Genie') + ' · ' + detail
    node.title = node.ariaLabel
    node.classList.toggle('ar-black-move', black)
    node.classList.toggle('ar-current', true)
    selected = node
    const icon = figurines[piece.piece]
    if (icon && piece.piece.toUpperCase() !== 'P' && !notation.includes('↔'))
      node.style.setProperty('--figure', '"' + icon + '"')
    const elapsed = now - previous[team]
    previous[team] = now
    const time = element(row, 'small', 'ar-elapsed', (elapsed / 1000).toFixed(1))
    time.classList.toggle('ar-black-move', black)
    time.style.setProperty('--elapsed', String(elapsed / 1000))
    if (black) row = undefined
    log.scrollTop = log.scrollHeight
  }
}

function validate(o: Options) {
  const c = o.minigames.asyncChess
  for (const key of ['moveCooldownSeconds', 'durationSeconds'] as const)
    requireValue('asyncChess.' + key, Number.isFinite(c[key]) && c[key] > 0)
  for (const key of ['genieSecondsPerExtraHuman'] as const)
    requireValue('asyncChess.' + key, Number.isFinite(c[key]) && c[key] >= 0)
}

function start(r: Round) {
  const c = r.options.minigames.asyncChess
  const genie = r.players.find((p) => p.id === r.genieId)!
  const humans = r.players.filter((p) => p.id !== r.genieId)
  const board = setup(humans.length, r.twist, r.random, genie.wishIds.includes('army'))
  const holders = (wish: string) => new Set(humans.filter((p) => p.wishIds.includes(wish)).map((p) => p.id))
  const rookWishes = holders('rook')
  const mitosis = holders('mitosis')
  const iq = new Map(r.players.map((p) => [p.id, p.iq]))
  const lastMover = new WeakMap<Square, RoundPlayer>()
  function adjustIq(p: RoundPlayer, delta: number, reason?: string) {
    if (p.hasOrangeHead || p.id === r.genieId) return
    iq.set(p.id, Math.max(0, iq.get(p.id)! + delta))
    r.adjustIq(p.id, delta, reason)
  }
  function movesFor(p: RoundPlayer): MoveRules {
    return {
      trade: p.wishIds.includes('trade'),
      wrap: p.wishIds.includes('flat'),
      straight: p.wishIds.includes('reckless') && iq.get(p.id)! < 40,
    }
  }
  // A threat is about the position, even while the attacking piece is cooling.
  function kingThreatened() {
    const king = board.findIndex((s) => s?.piece === 'K')
    return humans.some((p) => {
      const moves = movesFor(p)
      return board.some((s, from) => s && owner(s) === 'humans' && legal(board, from, king, moves))
    })
  }
  const assists = new WeakMap<Square, string>()
  const contributors = new WeakMap<Square, Set<string>>()
  function projectCount(pawn: Square, id: string) {
    const team = contributors.get(pawn)
    return (team?.size ?? 0) + (team?.has(id) ? 0 : 1)
  }
  const queenWishes = holders('queen')
  let protectedKing = genie.wishIds.includes('guard')
  const guard = () => (protectedKing ? bodyguard(board) : undefined)
  const msPerSecond = r.twist === 'bullet' ? 500 : 1000
  const deadline =
    msPerSecond *
    Math.max(c.durationSeconds / 2, c.durationSeconds - c.genieSecondsPerExtraHuman * (humans.length - 1))
  const turns = new Map<string, number>()
  const waits = new Map<string, { until: number; duration: number }>()
  // Keep two human moves per Genie move, even when the Genie hits the one-second floor.
  const minGenieDelay = 1000
  const humanDelay = Math.max(c.moveCooldownSeconds * msPerSecond, (humans.length * minGenieDelay) / 2)
  const genieDelay = (2 * humanDelay) / humans.length
  const pieceCooldown = humanDelay / 2
  let last: number[] = [],
    paused = false,
    ended = false,
    frame = 0
  const audio = r.silent ? undefined : chessAudio()
  let inCheck = false
  let started = false
  let warned = deadline <= 10000
  const panel = element(r.screen, 'div', 'ar ar-host ar-chess')
  const table = element(panel, 'div', 'ar-table')
  const rack = element(table, 'div', 'ar-rack')
  const view = grid(rack)
  const logMove = movePanel(table, asyncChess.twists.find((t) => t.id === r.twist)?.name ?? r.twist, deadline)

  function markMoved(square: Square, player: RoundPlayer, now: number) {
    if (owner(square) === 'humans') square.readyAt = now + pieceCooldown
    lastMover.set(square, player)
  }

  function movePiece(from: number, to: number, player: RoundPlayer, now: number) {
    const { id } = player
    const unit = board[from]!
    const captured = board[to]
    if (captured) {
      const mover = lastMover.get(captured)
      if (mover) adjustIq(mover, -1, 'Piece lost')
      adjustIq(player, 1 + 5 * copies(player.wishIds, 'study'), 'Pieces Captured')
    }
    const assist = assists.get(unit)
    if (captured && assist && assist !== id) waits.delete(assist)
    let piece = unit.piece
    let stolen = unit.stolen
    if (piece === 'P' && to < 8) piece = 'Q'
    if (piece === 'p') {
      // Only an accepted pawn move can spend the mover's wish. A queen takes priority.
      if (to >= board.length - 8 || (player.wishIds.includes('project') && projectCount(unit, id) >= 3))
        piece = 'q'
      else if (captured && queenWishes.delete(id)) piece = 'q'
      else if (rookWishes.delete(id)) piece = 'r'
      else if (captured && captured.piece !== 'K' && player.wishIds.includes('theft')) {
        piece = captured.piece.toLowerCase()
        stolen = true
      }
    }
    board[from] = captured && unit.piece === 'p' && mitosis.delete(id) ? { piece: 'p' } : null
    board[to] = stolen ? { piece, stolen } : { piece }
    if (player.wishIds.includes('alley')) assists.set(board[to], id)
    if (piece === 'p') contributors.set(board[to], (contributors.get(unit) ?? new Set<string>()).add(id))
    markMoved(board[to], player, now)
  }

  function paint() {
    view.draw({ board, last, guard: guard(), side: 'humans', pieceCooldown }, r.now())
    for (const p of r.players) sync(p.id)
  }
  function sync(id: string, rejected?: ChessState['rejected']) {
    const player = r.players.find((p) => p.id === id)
    if (rejected === 'changed') audio?.play('illegal')
    const wait = waits.get(id)
    if (player)
      r.send(id, {
        board,
        side: side(r, player),
        moves: movesFor(player),
        guard: guard(),
        until: wait?.until ?? 0,
        moveCooldown: wait?.duration ?? 0,
        pieceCooldown,
        deadline,
        last,
        now: r.now(),
        project: player.wishIds.includes('project')
          ? board.flatMap((s, i) => (s?.piece === 'p' && projectCount(s, id) >= 3 ? [i] : []))
          : undefined,
        rejected,
      } satisfies ChessState)
  }
  function finish(winner: Side, summary: string) {
    if (ended) return
    ended = true
    view.time(deadline - r.now())
    view.result(winner, board, last[1])
    audio?.play(winner === 'humans' ? 'checkmate' : 'defend', 0.1)
    r.result?.(summary)
    r.finish(winner)
  }
  function timeout(now: number) {
    if (now < deadline) return false
    finish('genie', genie.name + ' held the line until time ran out')
    return true
  }
  paint()
  function tick() {
    if (ended || paused) return
    const now = r.now()
    if (timeout(now)) return
    // The host holds the clock at zero throughout the entrance and countdown.
    if (!started && now > 0) {
      started = true
      audio?.play('start')
    }
    if (!warned && deadline - now <= 10000) {
      warned = true
      audio?.play('tenseconds')
    }
    view.time(deadline - now)
    view.updateRings(now, pieceCooldown)
    frame = requestAnimationFrame(tick)
  }
  tick()
  return {
    reconnect(id: string) {
      sync(id)
    },
    paused(value: boolean) {
      if (paused === value) return
      paused = value
      // Session also pauses for the result banner. Let the winning sound finish.
      if (paused && !ended) audio?.silence()
      panel.classList.toggle('ar-paused', paused)
      if (paused) cancelAnimationFrame(frame)
      else tick()
    },
    stop() {
      ended = true
      audio?.stop()
      cancelAnimationFrame(frame)
      panel.remove()
    },
    input(id: string, msg: unknown) {
      const player = r.players.find((p) => p.id === id)
      if (!player || paused || ended || !record(msg)) return
      const now = r.now()
      if (timeout(now)) return
      const { from, to: target } = msg
      if (typeof from !== 'number' || typeof target !== 'number') return
      const unit = board[from]
      const trading = msg.trade === true
      const valid = trading ? canTrade : legal
      if (!unit || owner(unit) !== side(r, player) || !valid(board, from, target, movesFor(player)))
        return sync(id, 'changed')
      if ((waits.get(id)?.until ?? 0) > now || cooling(unit, now) || (trading && cooling(board[target], now)))
        return sync(id, 'wait')

      const sacrifice = board[target]?.piece === 'K' ? guard() : undefined
      if (sacrifice !== undefined) protectedKing = false
      const to = sacrifice ?? target
      const captured = trading ? null : board[to]
      const count = (key: string) => copies(player.wishIds, key)
      const turn = (turns.get(id) ?? 0) + 1
      turns.set(id, turn)
      const speed =
        0.9 ** count('quick') *
        0.95 ** count('gambit') *
        (turn <= 2 ? 0.6 ** count('opening') : 1) *
        (captured ? 0.7 ** count('capture') : 1) *
        (!trading && unit.piece.toLowerCase() === 'p' ? 0.85 ** count('march') : 1)
      const duration = (id === r.genieId ? genieDelay : humanDelay) * speed
      waits.set(id, { until: now + duration, duration })
      last = [from, to]
      if (trading) {
        board[from] = board[to]
        board[to] = unit
        markMoved(board[from]!, player, now)
        markMoved(unit, player, now)
      } else {
        movePiece(from, to, player, now)
        if (unit.piece === 'p' && !captured && to === from + 8 && count('orders')) {
          const neighbor = marchingPawn(board, from, now, player.wishIds.includes('flat'), r.random)
          if (neighbor !== undefined) {
            movePiece(neighbor, neighbor + 8, player, now)
            last.push(neighbor, neighbor + 8)
          }
        }
      }
      const origin = coord(from, board)
      const destination = coord(to, board)
      const kind = unit.piece.toUpperCase()
      if (captured) view.capture(owner(unit), captured)
      const prefix = kind === 'P' ? (captured ? origin[0] : '') : (generals[kind] ?? '')
      const promoted = board[to]!.piece !== unit.piece ? board[to]!.piece : ''
      let notation = trading
        ? origin + ' ↔ ' + destination
        : prefix + (captured ? 'x' : '') + destination + (promoted ? '=' + promoted.toUpperCase() : '')
      let detail = origin + (trading ? ' ↔ ' : captured ? ' × ' : ' → ') + destination
      if (promoted) detail += ' · ' + pieces[promoted]
      let promotion = !!promoted
      if (last.length === 4) {
        const [, , start, end] = last
        const extra = board[end]!.piece
        notation += ' + ' + coord(end, board) + (extra === 'p' ? '' : '=' + extra.toUpperCase())
        detail += ' · Marching Orders · ' + coord(start, board) + ' → ' + coord(end, board)
        if (extra !== 'p') {
          promotion = true
          detail += ' · ' + pieces[extra]
        }
      }
      const guardLabel = sacrifice === undefined ? '' : 'Bodyguard · '
      logMove(unit, guardLabel + notation, guardLabel + detail, now)
      paint()
      if (audio) {
        if (sacrifice !== undefined) audio.play('guard')
        else if (captured) audio.play('capture')
        else {
          const cue = id === r.genieId ? 'genie' : 'human'
          audio.play(cue)
          if (trading || last.length === 4) audio.play(cue, 0.07)
        }
        if (captured?.piece !== 'K') {
          const threatened = kingThreatened()
          if (threatened && !inCheck) audio.play('check', 0.08)
          else if (promotion) audio.play('promote', 0.08)
          inCheck = threatened
        }
      }
      if (captured?.piece === 'K') finish('humans', player.name + ' captured the king')
      else if (!humans.some((p) => canMoveBlack(board, movesFor(p))))
        finish('genie', genie.name + ' stopped every black piece')
    },
  }
}

function controller(phone: Phone) {
  const panel = element(phone.root, 'div', 'ar ar-pad ar-chess-pad')
  panel.hidden = true
  const view = grid(panel, tap)
  const note = element(panel, 'div', 'ar-note')
  const message = element(note, 'span', '')
  const cooldown = element(note, 'div', 'ar-cooldown')
  cooldown.role = 'progressbar'
  cooldown.ariaLabel = 'Cooldown'
  const track = element(cooldown, 'div', 'cc-progress-bar-component')
  const fill = element(track, 'div', 'cc-progress-bar-complete')
  const timer = element(cooldown, 'span', 'ar-cooldown-time')
  const trade = element(panel, 'button', 'ar-trade', 'Trade places')
  trade.hidden = true
  let trading = false
  trade.onclick = () => {
    if (paused || stopped || pending || !state?.moves?.trade) return
    trading = !trading
    selected = -1
    render()
  }
  let selected = -1,
    state: ChessState | undefined
  let frame = 0,
    stopped = false,
    paused = false,
    pending = false
  let offset = 0
  function tap(i: number) {
    if (paused || stopped || pending || !state) return
    const square = state.board[i]
    if (selected !== -1 && (trading ? canTrade : legal)(state.board, selected, i, state.moves)) {
      // Only the host knows when this tap will arrive. Keep the selection on an early reply.
      pending = true
      render()
      phone.send(trading ? { from: selected, to: i, trade: true } : { from: selected, to: i })
      return
    }
    selected = square && owner(square) === state.side && i !== selected ? i : -1
    render()
  }
  function render(force = true) {
    if (!state || stopped) return
    if (!paused && !frame) frame = requestAnimationFrame(tick)
    const now = phone.now() + offset
    view.time(state.deadline - now)
    const remaining = state.until - now
    const waiting = remaining > 0
    if (waiting) {
      const fraction = Math.min(1, remaining / state.moveCooldown)
      fill.style.transform = 'scaleX(' + fraction + ')'
      const percent = String(Math.ceil(fraction * 100))
      if (cooldown.ariaValueNow !== percent) cooldown.ariaValueNow = percent
      const seconds = (Math.ceil(remaining / 100) / 10).toFixed(1)
      if (timer.textContent !== seconds + 's') {
        timer.textContent = seconds + 's'
        cooldown.ariaValueText = seconds + ' seconds remaining'
      }
    }
    // Refresh legal destinations when either kind of wait expires, even without a new packet.
    if (!force && cooldown.hidden === !waiting && !view.updateRings(now, state.pieceCooldown)) return
    cooldown.hidden = !waiting
    setText(message, waiting ? '' : hint(state))
    trade.hidden = !state.moves?.trade
    trade.ariaPressed = String(trading)
    setText(trade, trading ? 'Cancel trade' : 'Trade places')
    view.draw(state, now, selected, !waiting && !pending, trading)
  }
  function hint(s: ChessState) {
    if (pending) return 'Checking move…'
    if (trading) return selected < 0 ? 'Select a piece to trade.' : 'Tap a highlighted neighbor to swap.'
    if (s.project?.includes(selected)) return 'Group Project · Move to make a queen.'
    if (s.rejected === 'changed' && selected < 0) return 'Board changed. Try again.'
    return ''
  }
  function tick() {
    frame = 0
    render(false)
  }
  return {
    paused(value: boolean) {
      if (value) {
        cancelAnimationFrame(frame)
        frame = 0
      }
      paused = value
      panel.classList.toggle('ar-paused', paused)
      pending = false
      offset = 0
      render()
    },
    receive(message: unknown) {
      if (stopped || !record(message) || !Array.isArray(message.board)) return
      panel.hidden = false
      state = message as ChessState
      if (!state.moves?.trade || (pending && !state.rejected && state.last[0] === selected)) trading = false
      offset = Math.max(0, state.now - phone.now())
      pending = false
      if (state.rejected === 'changed' || (!state.rejected && state.last.includes(selected))) selected = -1
      render()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(frame)
      panel.remove()
    },
  }
}

export const asyncChess: Game = {
  title: 'Async Chess',
  music: roundTrack('async-chess'),
  ready: { sticker: 'still' },
  twists: [
    pick('classic', 'Classic', 'Defend the king against two knights and an army of pawns.'),
    pick(
      'bullet',
      'Bullet Time',
      'Half the round time. Faster moves up to the Genie’s one-second base limit.',
    ),
    pick('960', 'Chess960', 'Shuffle the white back rank each round.'),
    pick('shogi', 'Shogi', 'Gold 金 and Silver 銀 generals replace bishops and knights.'),
  ],
  wishes: (side) => [
    wish('common', 'quick', ['cooldown'], 'Blitz', '10% shorter waits on every move.'),
    wish(
      'common',
      'opening',
      ['cooldown', 'opening'],
      'Opening Book',
      '40% shorter waits on your first two moves.',
    ),
    wish('rare', 'capture', ['cooldown', 'capture'], 'Take Five', '30% shorter waits after a capture.'),
    wish('common', 'march', ['cooldown', 'pawn'], 'March', '15% shorter waits on pawn moves.'),
    ...(side === 'genie'
      ? [
          penaltyWish('rare', 'gambit', ['cooldown'], 'Gambit', '5% shorter waits.'),
          once(
            'legendary',
            'army',
            ['pawn', 'opening'],
            'An Army of Pawns',
            'Start each round with a second row of pawns.',
          ),
          once(
            'legendary',
            'guard',
            ['capture', 'defense'],
            'Royal Bodyguard',
            'Once per round, a neighboring white piece takes a capture for your king.',
          ),
        ]
      : [
          wish(
            'rare',
            'study',
            ['capture', 'high-iq'],
            'Field Study',
            'Earn 5 extra IQ each time you capture a piece.',
          ),
          {
            ...once(
              'rare',
              'trade',
              ['position', 'promotion'],
              'Trade Places',
              'Swap two neighboring friendly pieces instead of moving.',
            ),
            requires: { anyWish: ['rook', 'queen', 'theft', 'project'] },
          },
          once(
            'legendary',
            'orders',
            ['pawn', 'position'],
            'Marching Orders',
            'Move a pawn one step without capturing. One ready pawn beside it advances too, chosen at random.',
          ),
          once(
            'legendary',
            'flat',
            ['position'],
            'Flat Earth',
            'Your pieces can cross between the left and right edges.',
          ),
          once(
            'rare',
            'reckless',
            ['low-iq', 'pawn', 'capture'],
            'Too Dumb to Know Better',
            'Below 40 IQ, your pawns can capture straight ahead.',
          ),
          once(
            'rare',
            'alley',
            ['team', 'capture', 'cooldown'],
            'Alley-Oop',
            'Your wait ends if a teammate captures with a piece you just moved.',
          ),
          {
            ...once(
              'legendary',
              'project',
              ['pawn', 'promotion', 'team'],
              'Group Project',
              'Move a pawn handled by three different humans, including you, to make it a queen.',
            ),
            requires: { minHumans: 3 },
          },
          once(
            'legendary',
            'theft',
            ['pawn', 'promotion', 'capture'],
            'Identity Theft',
            'Your pawn takes the form of each piece it captures.',
          ),
          once(
            'rare',
            'mitosis',
            ['pawn', 'capture'],
            'Mitosis',
            'Your first pawn capture each round leaves a pawn behind.',
          ),
          once(
            'legendary',
            'rook',
            ['pawn', 'promotion'],
            'Fortify',
            'The first pawn you move each round becomes a rook.',
          ),
          once(
            'legendary',
            'queen',
            ['pawn', 'capture', 'promotion'],
            'Crowning Glory',
            'Your first pawn capture each round turns that pawn into a queen.',
          ),
        ]),
  ],

  readyCue: () => 'Black must capture the white king. Pawns become queens on the far rank.',
  instructions: 'Tap a piece, then its destination.',
  validate,
  start,
  controller,
}
