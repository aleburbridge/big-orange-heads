import { games } from '../catalog'
import { DemoBot } from './bots'
import type { HostPacket, Snapshot } from '../messages'
import { isReady, record } from '../messages'
import type { GameState } from '../gameState'
import { defaultMask, type Mask } from '../genie/selection'
import { Session } from '../session'

// Switching the local controller is independent of the multiplayer reconnect protocol.
export class DemoTable {
  private readonly session: Session
  private readonly options: GameState['options']
  private readonly now: () => number
  get game() {
    return this.session.view()
  }
  private seats: Map<string, DemoBot>
  private views = new Map<string, Snapshot>()
  private receive?: (packet: HostPacket) => void
  private current: string

  constructor(
    private readonly screen: HTMLElement,
    state: GameState,
    private changed: () => void,
    readonly standaloneShowdown = state.phase === 'showdownReady',
  ) {
    this.seats = new Map(state.players.map(({ id }, i) => [id, new DemoBot(i)]))
    const available = isReady(state.phase) && state.players.find((p) => !state.ready.includes(p.id))
    this.current = (available || state.players[0]).id
    this.options = structuredClone(state.options)
    this.session = new Session(state, {
      roundScreens: true,
      games: { [state.game]: games[state.game] },
      screen,
      changed,
      send: (id, packet) => {
        const copy = packet.type === 'control' ? structuredClone(packet) : packet
        if (copy.type === 'state') this.views.set(id, copy)
        if (id === this.current) this.receive?.(copy)
        else if (copy.type === 'control') this.seats.get(id)?.receive(copy.roundId, copy.data)
      },
    })
    this.now = this.game.now
  }

  // Restore at Ready so the host, phones and minigame all see the same roster.
  withGenieMask(mask: Mask) {
    const game = this.game
    if (!isReady(game.phase) || game.cue || (game.genieMask ?? defaultMask) === mask) return this
    const state = this.session.checkpoint()
    state.players = state.players.map((p) => (p.id === state.genie ? { ...p, mask } : p))
    const next = new DemoTable(this.screen, state, this.changed, this.standaloneShowdown)
    next.current = this.current
    return next
  }

  get selected() {
    return this.current
  }
  get botSeats() {
    const bots = new Set(this.seats.keys())
    bots.delete(this.current)
    return bots
  }

  connect = (receive: (packet: HostPacket) => void) => {
    this.receive = receive
    this.session.start()
    this.session.connections(new Set(this.seats.keys()))
    const timer = setInterval(() => {
      this.session.tick()
      for (const [id, bot] of this.seats) {
        const view = this.views.get(id)
        if (!view || id === this.current) continue
        bot.tick(view, this.options, this.now(), (input) => this.session.input(id, input))
      }
    }, 50)
    return {
      send: (packet: unknown) => {
        const id = this.current
        queueMicrotask(() => {
          if (!this.receive || id !== this.current) return
          // Keep seats selectable until the user starts the round.
          if (
            record(packet) &&
            packet.type === 'ready' &&
            packet.roundId === this.views.get(id)?.roundId &&
            isReady(this.views.get(id)?.phase)
          ) {
            for (const bot of this.botSeats) this.session.input(bot, packet)
          }
          this.session.input(id, packet)
        })
      },
      close: () => {
        clearInterval(timer)
        this.receive = undefined
        this.session.dispose()
      },
    }
  }

  select(id: string) {
    const view = this.views.get(id)
    if (!this.receive || !view || !isReady(view.phase) || view.ready || id === this.current) return
    this.current = id
    this.receive({ type: 'init', session: view.session, options: structuredClone(this.options) })
    this.receive({ ...view, now: this.now() })
    this.changed()
  }
}
