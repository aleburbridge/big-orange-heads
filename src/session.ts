import { genieResultMs, genieWinProgress, iqResults, type GenieProgress } from './iqRecap'
import type { Delivery, Game, Random, Side } from './types'
import { validateGameState, type GameState } from './gameState'
import { MatchClock } from './matchClock'
import { controllerView, matchView, roundRoster, type MatchView } from './views'
import { Progression } from './progression'
import { showdowns } from './showdown/catalog'
import type { Showdown } from './showdown/types'
import {
  countdownSeconds,
  flightMs,
  freshTilt,
  isLive,
  isReady,
  record,
  type HostPacket,
  type RoundCue,
} from './messages'

export const headRevealMs = 5000
const heartLossMs = 4000
const winnerMs = 5100
const showdownSplashMs = 3000

export type Runtime = {
  screen: HTMLElement
  games: Record<string, Game>
  send: (id: string, message: HostPacket, delivery?: Delivery) => void
  changed: () => void
  // Screen hosts present the palace flight, countdown and winner over the game.
  roundScreens?: boolean
  silent?: boolean
  clock?: () => number
  random?: Random
}

// Coordinates the transport, the pausable host clock and the active minigame.
export class Session {
  private readonly id = 'game-' + crypto.getRandomValues(new Uint32Array(4)).join('-')
  protected readonly match: Progression
  private readonly clock: MatchClock
  private readonly random: Random
  private readonly disconnected: Set<string>
  private current?: ReturnType<Game['start']>
  private newHeads?: MatchView['newHeads']
  private victoryTilt = 0
  private victorySpin = 0
  private tiltSeq = 0
  private heartLoss = false
  private resultIq?: ReturnType<typeof iqResults>
  private genieProgress?: GenieProgress
  private recapAt?: number
  private cue?: RoundCue
  private cueStart = 0
  private settling = false
  private lifecycle: 'created' | 'running' | 'disposed' = 'created'
  private get running() {
    return this.lifecycle === 'running'
  }

  constructor(
    saved: GameState,
    private io: Runtime,
  ) {
    validateGameState(saved, io.games)
    this.random = io.random ?? Math.random
    this.disconnected = new Set(saved.disconnected)
    this.clock = new MatchClock(
      saved.elapsed,
      this.disconnected.size > 0 && saved.phase !== 'victory',
      io.clock,
    )
    this.match = new Progression(saved, {
      id: this.id,
      now: this.now,
      games: io.games,
      random: this.random,
      // Keep the last painted frame under the result until the sky covers it.
      stopRound: () => {
        if (this.cue?.kind !== 'result') this.stopGame()
      },
    })
  }

  view() {
    const recap = this.heartLoss ? 'heart' : this.resultIq?.frames[this.resultIq.index]
    const pose = { tilt: this.victoryTilt, spin: this.victorySpin }
    return matchView(
      this.match,
      this.id,
      this.clock,
      this.waiting,
      this.cue,
      this.newHeads,
      recap,
      pose,
      this.genieProgress,
    )
  }
  private now = () => this.clock.now()
  private get paused() {
    return this.clock.paused
  }
  private get waiting() {
    return this.match.players.filter(
      (p) => this.disconnected.has(p.id) || (isLive(this.match.phase) && !this.match.ready.has(p.id)),
    )
  }

  start() {
    if (this.lifecycle !== 'created') return
    this.lifecycle = 'running'
    this.clock.start()
    for (const p of this.match.players) if (!this.disconnected.has(p.id)) this.init(p.id)
    this.publish()
  }
  private init(id: string) {
    this.io.send(id, { type: 'init', session: this.id, options: structuredClone(this.match.options) })
  }
  private publish() {
    if (!this.running) return
    for (const p of this.match.players) {
      if (this.disconnected.has(p.id)) continue
      this.io.send(p.id, controllerView(this.match, p, this.id, this.clock, this.cue))
    }
    this.io.changed()
  }

  private settle<T>(action: () => T): T {
    const outer = this.settling
    this.settling = true
    try {
      // Both manual locks and the timer can settle a wish, including an immediate win.
      const candidates =
        this.io.roundScreens && this.match.phase === 'wish'
          ? this.match.players.filter((p) => !p.hasOrangeHead)
          : undefined
      const result = action()
      if (candidates && this.match.phase !== 'wish') {
        const awarded = candidates.filter((p) => p.hasOrangeHead)
        if (awarded.length) {
          this.newHeads = awarded.map(({ id, name, face }) => ({ id, name, face }))
          this.clock.hold()
        }
      }
      return result
    } finally {
      this.settling = outer
    }
  }
  checkpoint(): GameState {
    if (this.settling) throw Error('Cannot checkpoint during a transition')
    if (this.lifecycle === 'disposed') throw Error('Cannot checkpoint a disposed match')
    return this.match.checkpoint([...this.disconnected])
  }

  private begin() {
    const m = this.match
    if (this.paused) return
    if (this.io.roundScreens) this.clock.hold()
    if (!m.begin()) {
      this.clock.release()
      return
    }
    if (this.io.roundScreens) this.cue = { kind: 'enter' }
    this.publish()
    const { roundId, roundStart, phase } = m
    let closed = false
    const open = () => !closed && this.running && m.phase === phase && m.roundId === roundId
    const round = {
      screen: this.io.screen,
      silent: this.io.silent,
      players: roundRoster(m.players, m.genie),
      genieId: m.genie,
      random: this.random,
      now: () => Math.max(0, this.now() - roundStart),
      send: (to: string, data: unknown, delivery?: Delivery) => {
        if (open()) this.io.send(to, { type: 'control', roundId, data }, delivery)
      },
    }
    const acceptResult = (label: string, side?: Side) => {
      if (!open() || this.paused || this.cue) return false
      // Close before pausing the renderer or applying rewards. Both can call back into the round.
      closed = true
      this.showResult(label, side)
      return true
    }
    const mount = (running: ReturnType<Game['start']>) => {
      // A game may finish or the host may leave during its first synchronous frame.
      if (open()) this.current = running
      else {
        running.stop?.()
        this.io.screen.replaceChildren()
      }
    }
    if (phase === 'showdown') {
      const showdown: Showdown = {
        ...round,
        options: structuredClone(m.options),
        finish: (result) => {
          const winner = m.players.find((p) => p.id === result.winner && p.id !== m.genie)
          if (!winner || !acceptResult(winner.name + ' wins!')) return
          if (this.settle(() => m.finishShowdown(result.winner))) this.publish()
        },
      }
      const game = showdowns[m.state.game]
      mount(game.start(showdown, () => game.introTime?.(this.cue, this.clock.heldFor - this.cueStart) ?? 0))
      return
    }
    let summary = ''
    const running = m.currentGame.start({
      ...round,
      options: structuredClone(m.options),
      roundNumber: m.state.number,
      introElapsed: () => (this.cue?.kind === 'intro' ? this.clock.heldFor - this.cueStart : undefined),
      twist: m.state.twist,
      adjustIq: (id, delta, reason) => {
        if (open() && !this.paused && !this.cue) m.adjustIq(id, delta, reason)
      },
      result: (text) => {
        if (open() && !this.paused) summary = text
      },
      finish: (winner) => {
        if (winner !== 'genie' && winner !== 'humans') return
        const label = winner === 'genie' ? m.leader!.name + ' wins!' : 'Humans win!'
        if (!acceptResult(label, winner)) return
        const changes = this.settle(() => m.finish(winner, summary))
        if (this.io.roundScreens && changes)
          this.resultIq = iqResults(round.players, m.players, round.genieId, m.options.iq.start, changes)
        this.publish()
      },
    })
    mount(running)
  }
  private showResult(winner: string, side?: Side) {
    if (!this.io.roundScreens) return
    this.clock.hold()
    this.recapAt = undefined
    this.genieProgress = undefined
    this.cue = { kind: 'result', winner, side }
    this.current?.paused?.(true)
  }
  private advanceCue(cue: RoundCue) {
    const elapsed = this.clock.heldFor
    switch (cue.kind) {
      case 'enter': {
        if (elapsed < flightMs) return
        this.cueStart = elapsed
        const game =
          this.match.phase === 'playing' ? this.match.currentGame : showdowns[this.match.state.game]
        const { introMs } = game
        if (game.countdown === 'skip') this.cue = undefined
        else if (introMs) this.cue = { kind: 'intro', durationMs: introMs }
        else this.cue = { kind: 'countdown', count: countdownSeconds }
        break
      }
      case 'intro':
        if (elapsed - this.cueStart < cue.durationMs) return
        this.cueStart = elapsed
        this.cue = { kind: 'countdown', count: countdownSeconds }
        break
      case 'countdown': {
        const count = countdownSeconds - Math.floor((elapsed - this.cueStart) / 1000)
        if (count === cue.count) return
        this.cue = count > 0 ? { kind: 'countdown', count } : undefined
        break
      }
      case 'result':
        if (elapsed < winnerMs) return
        if (cue.side === 'genie' && elapsed < winnerMs + genieResultMs) {
          const progress = genieWinProgress(elapsed - winnerMs)
          if (progress !== this.genieProgress) {
            this.genieProgress = progress
            this.io.changed()
          }
          return
        }
        if (this.recapAt === undefined) {
          this.heartLoss = cue.side === 'humans'
          this.recapAt = elapsed + (this.heartLoss ? heartLossMs : 0)
          if (this.heartLoss) this.io.changed()
        }
        if (elapsed < this.recapAt) return
        this.heartLoss = false
        // Keep phones on the winner and the choice deadline frozen while the TV shows IQ.
        if (this.resultIq) {
          const results = this.resultIq
          const time = elapsed - this.recapAt
          const previous = results.index
          while (results.frames[results.index + 1]?.at <= time) results.index++
          if (time < results.duration) {
            if (results.index !== previous) this.io.changed()
            return
          }
        }
        if (this.match.phase === 'showdownReady') {
          this.cueStart = elapsed
          this.cue = { kind: 'announce', side: 'humans', showdown: true }
          break
        }
        this.cueStart = elapsed
        this.cue = { ...cue, kind: 'return' }
        break
      case 'announce':
        if (elapsed - this.cueStart < showdownSplashMs) return
        this.cueStart = elapsed
        this.cue = { ...cue, kind: 'return' }
        break
      case 'return':
        if (elapsed - this.cueStart < flightMs) return
        this.stopGame()
        this.resultIq = undefined
        this.cue = undefined
        break
    }
    if (!this.cue) this.clock.release()
    this.publish()
  }
  private stopGame() {
    this.current?.stop?.()
    this.current = undefined
    this.io.screen.replaceChildren()
  }
  tick() {
    if (!this.running || this.paused || this.settling) return
    if (this.newHeads) {
      if (this.clock.heldFor < headRevealMs) return
      this.newHeads = undefined
      this.clock.release()
      this.publish()
      return
    }
    if (this.cue) return this.advanceCue(this.cue)
    if (this.settle(() => this.match.tick())) this.publish()
  }
  private syncPause() {
    const waiting = this.waiting.length > 0
    if (waiting === this.paused) return
    this.clock.setPaused(waiting)
    if (isLive(this.match.phase)) this.current?.paused?.(waiting)
  }
  connections(connected: ReadonlySet<string>) {
    if (!this.running) return
    let change = false
    for (const { id } of this.match.players) {
      if (connected.has(id)) {
        if (!this.disconnected.delete(id)) continue
        this.init(id)
      } else {
        if (this.disconnected.has(id)) continue
        this.disconnected.add(id)
        this.match.disconnect(id)
        if (id === this.match.genie) {
          this.victoryTilt = 0
          this.tiltSeq = 0
        }
      }
      change = true
    }
    if (!change) return
    if (this.match.phase !== 'victory') this.syncPause()
    this.publish()
  }
  input(id: string, msg: unknown) {
    const m = this.match
    if (!this.running || this.settling || !record(msg) || this.disconnected.has(id)) return
    if (m.phase === 'victory') {
      if (id !== m.genie || msg.session !== this.id) return
      if (msg.type === 'spin') {
        this.victorySpin++
        this.io.changed()
        return
      }
      // Keep the pose local to the TV. Motion samples never republish private views.
      if (msg.type === 'victoryTilt' && freshTilt(msg, this.tiltSeq)) {
        this.tiltSeq = msg.seq
        if (this.victoryTilt !== msg.tilt) {
          this.victoryTilt = msg.tilt
          this.io.changed()
        }
      }
      return
    }
    const p = m.players.find((p) => p.id === id)
    if (!p) return
    if (this.cue && !(isLive(m.phase) && msg.type === 'ready')) return
    if (msg.type === 'ready' && msg.roundId === m.roundId && m.markReady(id)) {
      if (isLive(m.phase)) this.current?.reconnect?.(id)
      this.syncPause()
      if (isReady(m.phase) && m.ready.size === m.players.length) this.begin()
      else this.publish()
      return
    }
    if (this.paused) return
    if (m.until && this.now() >= m.until) this.tick()
    if (!this.running || this.match.phase === 'victory') return
    if (msg.type === 'control' && isLive(m.phase) && msg.roundId === m.roundId) {
      this.current?.input?.(id, msg.data)
    } else if (msg.type === 'choice') {
      if (this.settle(() => m.choose(id, msg.id, msg.slots, msg.confirm))) this.publish()
    }
  }
  dispose() {
    if (this.lifecycle === 'disposed') return
    const started = this.running
    this.lifecycle = 'disposed'
    this.clock.setPaused(true)
    if (started) this.stopGame()
  }
}
