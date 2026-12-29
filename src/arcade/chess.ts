import type { Game, Round, Phone, Options, Side } from '../types'
import { element, photo, side, requireValue, record } from './shared'

type Square = { piece: string; ready: number }
type Board = (Square | null)[]
type ChessState = {
  board: Board
  side: Side
  until: number
  deadline: number
  last: number[]
  notice?: string
}
const artwork: Record<string, string> = {
  p: 'black-pawn',
  P: 'pawn',
  N: 'knight',
  B: 'bishop',
  Q: 'queen',
  K: 'king',
  R: 'rook',
}
const pieces: Record<string, string> = {
  p: 'Black pawn',
  P: 'White pawn',
  N: 'Knight',
  B: 'Bishop',
  Q: 'Queen',
  K: 'King',
  R: 'Rook',
}
function coord(i: number) {
  return 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8))
}
function owner(s: Square) {
  return s.piece === 'p' ? 'humans' : 'genie'
}

export function setup() {
  return Array.from('........pppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR', (piece) =>
    piece === '.' ? null : { piece, ready: 0 },
  )
}

// Capturing the king ends the game. There is no check, castling or en passant.
export function legal(board: Board, from: number, to: number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from > 63 || to > 63)
    return false
  const unit = board[from],
    target = board[to]
  if (!unit || (target && owner(unit) === owner(target))) return false
  const dx = (to % 8) - (from % 8),
    row = Math.floor(from / 8)
  const dy = Math.floor(to / 8) - row
  const x = Math.abs(dx),
    y = Math.abs(dy)
  switch (unit.piece) {
    case 'p':
    case 'P': {
      const dir = unit.piece === 'p' ? 1 : -1
      if (target) return x === 1 && dy === dir
      return !dx && (dy === dir || (dy === 2 * dir && row === (dir === 1 ? 1 : 6) && !board[from + 8 * dir]))
    }
    case 'K':
      return Math.max(x, y) === 1
    case 'N':
      return x * y === 2
    case 'Q':
    case 'B':
    case 'R': {
      if (unit.piece === 'B' && x !== y) return false
      if (unit.piece === 'R' && x && y) return false
      if (x && y && x !== y) return false
      const step = Math.sign(dx) + 8 * Math.sign(dy)
      for (let i = from + step; i !== to; i += step) if (board[i]) return false
      return true
    }
    default:
      return false
  }
}

function canAdvance(board: Board) {
  return board.some((s, i) => s?.piece === 'p' && [7, 8, 9, 16].some((step) => legal(board, i, i + step)))
}

function grid(parent: HTMLElement, tap?: (square: number) => void) {
  const board = element(parent, 'div', 'ar-board')
  const cells = Array.from({ length: 64 }, (_, i) => {
    const cell = element(board, tap ? 'button' : 'div', 'ar-square')
    cell.classList.toggle('ar-dark', !!((i + Math.floor(i / 8)) % 2))
    if (tap) cell.onclick = () => tap(i)
    return cell
  })
  return (state: Pick<ChessState, 'board' | 'last'>, now: number, selected = -1) => {
    for (const [i, cell] of cells.entries()) {
      const square = state.board[i]
      const code = square?.piece ?? ''
      const image = code ? "url('/art/" + artwork[code] + ".webp')" : ''
      if (cell.ariaLabel !== coord(i) + ' ' + (pieces[code] ?? 'empty')) cell.style.backgroundImage = image
      cell.classList.toggle('ar-occupied', !!code)
      cell.ariaLabel = [coord(i), pieces[code] ?? 'empty'].join(' ')
      cell.classList.toggle('ar-white', !!square && owner(square) === 'genie')
      cell.classList.toggle('ar-rest', !!square && square.ready > now)
      cell.classList.toggle('ar-last', state.last.includes(i))
      cell.classList.toggle('ar-source', i === selected)
      cell.classList.toggle('ar-legal', selected >= 0 && legal(state.board, selected, i))
    }
  }
}

function validate(o: Options) {
  const c = o.minigames.asyncChess
  requireValue('asyncChess.iqGain', Number.isSafeInteger(c?.iqGain) && c.iqGain >= 0)
  for (const key of ['moveCooldownSeconds', 'durationSeconds'] as const)
    requireValue('asyncChess.' + key, Number.isFinite(c[key]) && c[key] > 0)
  for (const key of ['genieSecondsPerExtraHuman', 'secondsPerStrength'] as const)
    requireValue('asyncChess.' + key, Number.isFinite(c[key]) && c[key] >= 0)
}

function start(r: Round) {
  const c = r.options.minigames.asyncChess
  const board = setup()
  const humans = r.players.filter((p) => p.id !== r.genieId)
  const genie = r.players.find((p) => p.id === r.genieId)!
  const teamStrength = humans.reduce((total, p) => total + p.stats.strength, 0) / humans.length
  const offset =
    (teamStrength - genie.stats.strength) * c.secondsPerStrength -
    c.genieSecondsPerExtraHuman * (humans.length - 1)
  const mod = r.modifier
  const timeBonus = mod?.id === 'clock' ? ((mod.side === 'humans' ? 1 : -1) * c.durationSeconds) / 4 : 0
  const deadline =
    1000 *
    Math.min(2 * c.durationSeconds, Math.max(c.durationSeconds / 2, c.durationSeconds + offset + timeBonus))
  const waits = new Map<string, number>()
  let last: number[] = [],
    paused = false,
    ended = false,
    frame = 0
  const panel = element(r.screen, 'div', 'ar ar-host ar-chess')
  const rack = element(panel, 'div', 'ar-rack')
  const draw = grid(rack)
  const strip = element(panel, 'div', 'ar-strip')
  const cutout = element(strip, 'div', 'ar-cutout')
  photo(cutout, 'hand', 'ar-hand')
  photo(cutout, 'saturn', 'ar-fruit')
  const clock = element(strip, 'strong', 'ar-countdown')
  const remaining = element(strip, 'b', 'ar-tag')
  element(strip, 'b', 'ar-rule', 'White · Protect the king')
  element(strip, 'b', 'ar-rule', 'Black · Reach the bottom or take the king')
  const log = element(strip, 'div', 'ar-note', 'Tap a piece, then a square.')

  function paint(now: number) {
    draw({ board, last }, now)
    remaining.textContent = board.filter((s) => s?.piece === 'p').length + ' pawns left'
  }
  function sync(id: string, notice?: string) {
    const player = r.players.find((p) => p.id === id)
    if (player)
      r.send(id, {
        board,
        side: side(r, player),
        until: waits.get(id) ?? 0,
        deadline,
        last,
        notice,
      } satisfies ChessState)
  }
  function finish(winner: Side, summary: string) {
    if (ended) return
    ended = true
    r.result?.(summary)
    r.finish(winner, () => {
      for (const p of r.players) {
        if (p.hasOrangeHead) continue
        const before = p.stats.iq
        p.stats.iq += c.iqGain
        const gain = p.stats.iq - before
        if (gain > 0) r.emit('iq.gained', { playerId: p.id, gain })
      }
    })
  }
  function timeout(now: number) {
    if (now < deadline) return false
    finish('genie', genie.name + ' held the line until time ran out')
    return true
  }
  let nextRefresh = 0
  function tick() {
    if (ended) return
    if (!paused) {
      const now = r.now()
      if (timeout(now)) return
      clock.textContent = Math.ceil((deadline - now) / 1000) + 's'
      if (now >= nextRefresh) {
        paint(now)
        nextRefresh = now + 150
      }
    }
    frame = requestAnimationFrame(tick)
  }
  tick()
  for (const player of r.players) sync(player.id)
  return {
    reconnect(id: string) {
      sync(id)
    },
    paused(value: boolean) {
      paused = value
    },
    stop() {
      ended = true
      cancelAnimationFrame(frame)
      panel.remove()
    },
    input(id: string, msg: unknown) {
      const player = r.players.find((p) => p.id === id)
      if (!player || paused || ended || !record(msg)) return
      const now = r.now()
      if (timeout(now)) return
      const { from, to } = msg
      if (typeof from !== 'number' || typeof to !== 'number') return
      const unit = board[from]
      if (
        !unit ||
        owner(unit) !== side(r, player) ||
        !legal(board, from, to) ||
        unit.ready > now ||
        (waits.get(id) ?? 0) > now
      )
        return sync(id, 'Board changed. Try again.')
      const quick = mod?.id === 'quick' && side(r, player) === mod.side
      const until = now + c.moveCooldownSeconds * (quick ? 750 : 1000)
      waits.set(id, until)
      const captured = board[to]
      board[from] = null
      board[to] = {
        piece: unit.piece === 'P' && to < 8 ? 'Q' : unit.piece,
        ready: unit.piece === 'p' ? until : 0,
      }
      last = [from, to]
      log.textContent = player.name + ' · ' + coord(from) + (captured ? ' × ' : ' → ') + coord(to)
      paint(now)
      for (const p of r.players) sync(p.id)
      if (captured?.piece === 'K') finish('humans', player.name + ' captured the king')
      else if (unit.piece === 'p' && to >= 56)
        finish('humans', player.name + ' promoted a pawn on ' + coord(to))
      else if (!canAdvance(board)) finish('genie', genie.name + ' stopped every pawn')
    },
  }
}

function controller(phone: Phone) {
  const panel = element(phone.root, 'div', 'ar ar-pad ar-chess-pad')
  panel.hidden = true
  const banner = element(panel, 'div', 'ar-heading')
  const role = element(banner, 'b', '', 'Get ready')
  const status = element(banner, 'span', 'ar-tag')
  const draw = grid(panel, tap)
  const note = element(panel, 'p', 'ar-note')
  let selected = -1,
    state: ChessState | undefined
  let frame = 0,
    stopped = false,
    paused = false,
    pending = false
  let shown = ''
  function tap(i: number) {
    if (paused || stopped || pending || !state) return
    const now = phone.now(),
      square = state.board[i]
    if (now >= state.deadline) return
    if (selected !== -1 && legal(state.board, selected, i)) {
      if (now < state.until) {
        note.textContent = 'Wait for your clock.'
        return
      }
      const from = selected
      selected = -1
      pending = true
      draw(state, now, selected)
      phone.send({ from, to: i })
      return
    }
    const mine = square && owner(square) === state.side
    selected = mine && i !== selected && square.ready <= now ? i : -1
    note.textContent =
      mine && square.ready > now
        ? 'That pawn is resting.'
        : selected >= 0
          ? 'Tap a highlighted square.'
          : 'Select one of your pieces.'
    draw(state, now, selected)
  }
  function tick() {
    if (stopped) return
    if (state && !paused) {
      const now = phone.now()
      const text =
        now < state.until
          ? 'Wait ' + ((state.until - now) / 1000).toFixed(1) + ' s'
          : Math.max(0, Math.ceil((state.deadline - now) / 1000)) + ' s left'
      const ready = state.board.filter((p) => p && p.ready > now).length
      if (shown !== text + ready) {
        shown = text + ready
        status.textContent = text
        draw(state, now, selected)
      }
    }
    frame = requestAnimationFrame(tick)
  }
  tick()
  return {
    paused(value: boolean) {
      paused = value
      pending = false
    },
    receive(message: unknown) {
      if (stopped || !record(message) || !Array.isArray(message.board)) return
      panel.hidden = false
      state = message as ChessState
      pending = false
      if (state.last.includes(selected)) selected = -1
      role.textContent = state.side === 'genie' ? 'White · Defend' : 'Black · Move down'
      note.textContent =
        state.notice ??
        (state.side === 'genie'
          ? 'Protect your king and back rank until time runs out.'
          : 'Take the king or reach the bottom. Share all pawns.')
      draw(state, phone.now(), selected)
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
  instructions:
    'Tap a piece and its destination. Black wins by taking the king or reaching the bottom. White must stop every pawn or survive the clock.',
  modifierOptions: (side) => [
    { id: 'clock', label: side === 'genie' ? 'Shorten the clock by 25%' : 'Extend the clock by 25%' },
    { id: 'quick', label: '25% shorter move waits' },
  ],
  validate,
  start,
  controller,
}
