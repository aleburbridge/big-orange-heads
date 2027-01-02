import type { Frame } from '../showdown'
import type { PlayerState, Options, Random } from '../types'
import { canTrade, cooling, legal, owner, type ChessState } from '../arcade/chess'
import type { Ticket } from '../arcade/racePhone'
import type { TargetFrame } from '../arcade/temple/target'
import { geenBot } from './geen'
import type { Frame as GeenFrame } from '../arcade/geen/types'
import { penguinMove } from './penguinBot'
import type { Frame as PenguinFrame } from '../arcade/penguins/match'
import { templeMove } from './templeBot'
import type { Frame as TempleFrame } from '../arcade/temple/match'
import type { Frame as HeartFrame } from '../arcade/heart/match'
import { width } from '../arcade/heart/rules'

// A demo move uses the game's own controller data and returns the delay until its next action.
export type BotMove = (turn: {
  player: PlayerState
  data: unknown
  elapsed: number
  index: number
  step: number
  example?: number
  random: Random
  options: Options
  send: (message: unknown) => void
}) => number | void

export const chessBot: BotMove = ({ data, elapsed, send, random, example, index, step }) => {
  const { board, side, until, moves } = data as ChessState
  if (elapsed < until) return until - elapsed + 100
  // Open with opposing pawns in the centre so there's time for a capture.
  const openingFile = example !== undefined && !step ? [4, 3, 5, 2, 6][index] : -1
  let best = -1
  let choice
  for (const [from, unit] of board.entries()) {
    if (!unit || owner(unit) !== side || cooling(unit, elapsed)) continue
    for (let to = 0; to < board.length; to++) {
      if (canTrade(board, from, to, moves)) {
        // Use a trade to bring a trapped piece forward through the pawn wall.
        if (
          unit.piece !== 'p' &&
          board[to]?.piece === 'p' &&
          to >= from + 7 &&
          best < 1 &&
          !cooling(board[to], elapsed)
        ) {
          best = 1
          choice = { from, to, trade: true }
        }
        continue
      }
      if (!legal(board, from, to, moves)) continue
      if (to % 8 === openingFile && Math.abs(to - from) === 16) {
        send({ from, to })
        return 500
      }
      const promotes = (unit.piece === 'p' && to >= board.length - 8) || (unit.piece === 'P' && to < 8)
      const value = (board[to]?.piece === 'K' ? 10 : promotes ? 5 : board[to] ? 3 : 0) + random()
      if (value > best) {
        best = value
        choice = { from, to }
      }
    }
  }
  if (choice) send(choice)
  return choice ? 1250 : 350
}

export const raceBot: BotMove = ({ data, index, send, options }) => {
  const ticket = data as Ticket
  if ('choices' in ticket) {
    if (!ticket.horse) send({ horse: ticket.choices[index % ticket.choices.length] })
    return 400
  }
  const progress = ticket.distance / options.minigames.horseRace.trackUnits
  // Take turns showing each button in the space of a few strides.
  if (ticket.targets.length && progress > 0.18 + 0.04 * index) {
    const target = ticket.horse === 2 ? ticket.targets.find((n) => n !== 2) : 2
    if (target && ticket.targets.includes(target)) send({ peel: target, peels: ticket.peels })
  }
  if (ticket.nitro && !ticket.rocket && progress > 0.35 + 0.04 * index) send({ nitro: ticket.nitro })
  return 400
}

export const heartBot: BotMove = ({ data, index, step, send, options, example }) => {
  const f = data as HeartFrame
  if (!f.hp || f.winner) return
  const packet = { seq: step + 1, epoch: f.epoch }
  if (f.genie) {
    const c = options.minigames.heartAttack
    const targets = f.targets ?? []
    const aim = (targets[Math.floor(step / 20) % targets.length] ?? width / 2) / width
    if (f.ready) send({ ...packet, type: 'release', aim })
    else if (f.action === 'gun') send({ ...packet, type: step % 10 === 0 ? 'release' : 'aim', aim })
    else if (!f.action && example !== undefined && f.goo && step < 5 && f.energy >= c.gooCost)
      send({ ...packet, type: 'goo', aim })
    else if (!f.action && f.energy >= f.blastCost) send({ ...packet, type: 'blast', aim })
    else if (!f.action && step % 120 < 50 && f.energy >= f.slamCost)
      send({ ...packet, type: aim < 0.5 ? 'left' : 'right', aim })
    else if (!f.action && step % 120 >= 50 && step % 120 < 70 && f.energy >= c.gunCost)
      send({ ...packet, type: 'gun', aim })
  } else {
    const x = f.x!,
      spots = f.weakSpots!
    const switchEyes = example === undefined ? 67 : 25
    const target =
      spots.length === 1
        ? spots[0]
        : spots[(index + Math.floor(step / switchEyes)) % spots.length] + (index - 2) * 38
    const dx = target - x
    const jump = f.waves?.some((w) => Math.abs(w - x) < 165) ?? false
    send({ ...packet, type: 'run', move: Math.abs(dx) > 40 ? Math.sign(dx) : 0, jump, fire: !jump })
  }
  return 100
}

export function hiveBot(random: Random): BotMove {
  const play = geenBot(random)
  return ({ data, step, send }) => {
    const move = play(data as GeenFrame, step)
    if (move) send(move)
    return 100
  }
}

export const snowballBot: BotMove = ({ data, step, example, send }) => {
  const f = data as PenguinFrame
  const move = penguinMove(f, step, example)
  if (move?.fire && f.weapon && !f.powerQueued) send({ type: 'power', epoch: f.epoch, pickup: f.pickup })
  if (move) send(move)
  return 100
}

export const templeBot: BotMove = ({ data, step, index, send, random }) => {
  const frame = data as TargetFrame | TempleFrame
  const seq = step + 1
  const action =
    'runners' in frame
      ? !frame.cooldown && !frame.finished
        ? {
            seq,
            epoch: frame.epoch,
            lane: frame.runners[Math.floor(random() * frame.runners.length)].lane,
          }
        : undefined
      : templeMove(frame, index, seq)
  if (action) send(action)
  return 100
}

export function bumperBot(): BotMove {
  // Bumper Balls numbers only the packets sent, not the intervening cooldown checks.
  let seq = 0
  return ({ player, data, random, send }) => {
    const { arena, cooldown, epoch } = data as Frame
    const act = (kind: string, x: number, y = 0) => send({ kind, x, y, epoch, seq: ++seq })
    if (cooldown !== undefined) {
      const target = arena.players[0]
      if (!cooldown && target) act('target', target.x, target.y)
      return 380
    }
    const me = arena.players.find((p) => p.id === player.id)
    if (!me) return 0
    const others = arena.players.filter((p) => p !== me)
    const target = others[Math.floor(random() * others.length)]
    if (target) act('steer', Math.tanh(2 * target.x - 3 * me.x), Math.tanh(2 * target.y - 3 * me.y))
    return 480
  }
}
