import type { Frame } from '../showdown'
import type { GameId } from '../catalog'
import type { Snapshot } from '../messages'
import type { Options, Random } from '../types'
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
type BotMove = (turn: {
  data: unknown
  elapsed: number
  index: number
  step: number
  example?: number
  random: Random
  options: Options
  send: (message: unknown) => void
}) => number | void

const chessBot: BotMove = ({ data, elapsed, send, random, example, index, step }) => {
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

const raceBot: BotMove = ({ data, index, send, options, example, step }) => {
  const ticket = data as Ticket
  if ('choices' in ticket) {
    if (!ticket.horse) send({ horse: ticket.choices[index % ticket.choices.length] })
    return 400
  }
  const progress = ticket.distance / options.minigames.horseRace.trackUnits
  // Take turns showing each button in the space of a few strides.
  const peel = example === undefined ? progress > 0.18 + 0.04 * index : step >= 2 + index * 3
  const nitro = example === undefined ? progress > 0.35 + 0.04 * index : step >= 1 + index * 3
  if (ticket.targets.length && peel) {
    const target = ticket.horse === 2 ? ticket.targets.find((n) => n !== 2) : 2
    if (target && ticket.targets.includes(target)) send({ peel: target, peels: ticket.peels })
  }
  if (ticket.nitro && !ticket.rocket && nitro) send({ nitro: ticket.nitro })
  return 400
}

const moves = {
  heartAttack: ({ data, index, step, send, options, example }) => {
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
  },
  penguins: ({ data, send, step, example }) => {
    const f = data as PenguinFrame
    const move = penguinMove(f, step, example)
    if (move?.fire && f.weapon && !f.powerQueued) send({ type: 'power', epoch: f.epoch, pickup: f.pickup })
    if (move) send(move)
    return 100
  },
  asyncChess: chessBot,
  horseRace: raceBot,
} satisfies Partial<Record<GameId, BotMove>>

export class DemoBot {
  private readonly playGeen
  private readonly moves: Record<GameId, BotMove> = {
    ...moves,
    geen: ({ data, step, send }) => {
      const move = this.playGeen(data as GeenFrame, step)
      if (move) send(move)
      return 100
    },
  }
  private next = 0
  private step = 0
  private stage = ''
  private control?: { roundId: string; data: unknown }

  constructor(
    private index: number,
    private example?: number,
    private random: Random = () => Math.random(),
  ) {
    this.playGeen = geenBot(random)
  }

  receive(roundId: string, data: unknown) {
    this.control = { roundId, data }
  }

  tick(view: Snapshot, options: Options, now: number, send: (input: unknown) => void) {
    if (view.cue) return
    const stage = view.prompt?.id || view.roundId + '/' + view.phase
    if (stage !== this.stage) {
      this.stage = stage
      this.step = 0
      if (this.example !== undefined) {
        // Pick horses before skipping ahead. Stagger chess moves so each one reads clearly.
        this.next = now + (view.game === 'horseRace' ? 0 : view.game === 'asyncChess' ? this.index * 450 : 50)
      } else {
        // Avoid giving the first seat a head start in a short dash fight.
        this.next =
          now +
          (view.game === 'geen' && view.phase === 'playing'
            ? 200 + this.random() * 400
            : 800 + this.index * 160)
      }
    }
    if (now < this.next || view.paused) return
    const { prompt, roundId } = view
    if (prompt && !prompt.locked) {
      const start = Math.floor(this.random() * prompt.items.length)
      const slots = Array.from({ length: prompt.picks }, (_, n) => (start + n) % prompt.items.length)
      this.next = Infinity
      send({ type: 'choice', id: prompt.id, slots, confirm: true })
      return
    }
    if (this.control?.roundId !== roundId) return
    if (view.phase === 'showdown') {
      if (view.game === 'templeRun') {
        const data = this.control.data as TargetFrame | TempleFrame
        const seq = ++this.step
        const action =
          'runners' in data
            ? !data.cooldown && !data.finished
              ? {
                  seq,
                  epoch: data.epoch,
                  target: data.runners[Math.floor(this.random() * data.runners.length)].id,
                }
              : undefined
            : templeMove(data, this.index, seq)
        if (action) send({ type: 'control', roundId, data: action })
        this.next = now + 100
        return
      }
      const { arena, cooldown, epoch } = this.control.data as Frame
      const act = (kind: string, x: number, y = 0) =>
        send({ type: 'control', roundId, data: { kind, x, y, epoch, seq: ++this.step } })
      if (cooldown !== undefined) {
        const target = arena.players[0]
        if (!cooldown && target) act('target', target.x, target.y)
        this.next = now + 380
      } else {
        const me = arena.players.find((p) => p.id === view.player.id)
        if (!me) return
        const others = arena.players.filter((p) => p !== me)
        const target = others[Math.floor(this.random() * others.length)]
        if (target) act('steer', Math.tanh(2 * target.x - 3 * me.x), Math.tanh(2 * target.y - 3 * me.y))
        this.next = now + 480
      }
      return
    }
    if (view.phase !== 'playing') return
    const delay = this.moves[view.game as GameId]({
      data: this.control.data,
      elapsed: now - view.roundStart,
      options,
      index: this.index,
      example: this.example,
      random: this.random,
      step: this.step++,
      send: (data) => send({ type: 'control', roundId, data }),
    })
    this.next = delay === undefined ? Infinity : now + delay
  }
}
