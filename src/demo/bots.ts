import type { GameId } from '../catalog'
import type { Snapshot } from '../messages'
import type { Options } from '../types'
import { legal, type ChessState } from '../arcade/chess'
import type { Stride } from '../arcade/race'
import type { Score } from '../arcade/pachinko'
import type { ThrowState } from '../motion/throw'

// A demo move uses the game's own controller data and returns the delay until its next action.
type BotMove = (turn: {
  data: unknown
  elapsed: number
  index: number
  step: number
  options: Options
  send: (message: unknown) => void
}) => number | void

const chessBot: BotMove = ({ data, elapsed, send }) => {
  const { board, side, until } = data as ChessState
  if (elapsed < until) return until - elapsed + 100
  let best = -1
  let choice
  for (const [from, unit] of board.entries()) {
    if (!unit || unit.ready > elapsed || (unit.piece === 'p' ? 'humans' : 'genie') !== side) continue
    for (let to = 0; to < 64; to++) {
      if (!legal(board, from, to)) continue
      const win = board[to]?.piece === 'K' || (side === 'humans' && to >= 56)
      const value = (win ? 10 : board[to] ? 3 : 0) + Math.random()
      if (value > best) {
        best = value
        choice = { from, to }
      }
    }
  }
  if (choice) send(choice)
  return choice ? 1250 : 350
}

const raceBot: BotMove = ({ data, index, send }) => {
  const { taps, foot } = data as Stride
  send({ tap: taps + 1, foot: foot === 'left' ? 'right' : 'left' })
  return 315 + index * 45 + Math.random() * 95
}

const pachinkoBot: BotMove = ({ data, index, options, send }) => {
  const { sent } = data as Score
  if (sent >= options.minigames.pachinko.ballsPerPlayer) return
  send({ kind: 'drop', launchId: sent + 1, x: Math.random() })
  return 800 + index * 110
}

const throwBot: BotMove = ({ data, step, send }) => {
  const { attempts, max, used } = data as ThrowState
  const attempt = Math.max(used, step)
  if (attempt >= attempts) return
  send({ type: 'arm', attempt })
  send({ type: 'launch', attempt, height: max * (0.3 + Math.random() * 0.52) })
  return 1300
}

const punchBot: BotMove = ({ options, elapsed, index, send }) => {
  const duration = options.minigames.punching.durationSeconds * 1000
  const final = elapsed >= duration
  send({ score: Math.floor(Math.min(duration, elapsed) / (350 + 45 * index)), final })
  if (!final) return 100
}

const spillBot: BotMove = ({ options, elapsed, index, send }) => {
  const final = elapsed >= options.minigames.dontSpill.durationSeconds * 1000
  const angle = 16 * Math.sin(elapsed / 540 + index)
  const score = Math.max(0, 100 - (elapsed / 1000) * (1.2 + index * 0.35))
  send({ score, angle, final })
  if (!final) return 100
}

const moves: Record<GameId, BotMove> = {
  asyncChess: chessBot,
  horseRace: raceBot,
  pachinko: pachinkoBot,
  phoneThrow: throwBot,
  punching: punchBot,
  dontSpill: spillBot,
}

export class DemoBot {
  private next = 0
  private step = 0
  private stage = ''
  private control?: { roundId: string; data: unknown }

  constructor(private index: number) {}

  receive(roundId: string, data: unknown) {
    this.control = { roundId, data }
  }

  tick(view: Snapshot, options: Options, now: number, send: (input: unknown) => void) {
    const stage = view.roundId + '/' + view.phase
    if (stage !== this.stage) {
      this.stage = stage
      this.step = 0
      this.next = now + 800 + this.index * 160
    }
    if (now < this.next || view.paused) return
    const { prompt, roundId } = view
    if (prompt && !prompt.locked) {
      const start = Math.floor(Math.random() * prompt.items.length)
      const slots = Array.from({ length: prompt.picks }, (_, n) => (start + n) % prompt.items.length)
      this.next = Infinity
      send({ type: 'choice', id: prompt.id, slots, confirm: true })
      return
    }
    if (view.phase !== 'playing' || this.control?.roundId !== roundId) return
    const delay = moves[view.game as GameId]({
      data: this.control.data,
      elapsed: now - view.roundStart,
      options,
      index: this.index,
      step: this.step++,
      send: (data) => send({ type: 'control', roundId, data }),
    })
    this.next = delay === undefined ? Infinity : now + delay
  }
}
