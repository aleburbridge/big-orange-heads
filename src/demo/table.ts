import { showdowns } from '../catalog'
import { isReady, record, type HostPacket } from '../messages'
import type { GameState } from '../gameState'
import { defaultMask, type Mask } from '../genie/selection'
import { seatSession } from './seats'

// Switching the local controller is independent of the multiplayer reconnect protocol.
export class DemoTable {
  private readonly seats
  get game() {
    return this.seats.session.view()
  }
  private receive?: (packet: HostPacket) => void
  private current: string

  constructor(
    private readonly screen: HTMLElement,
    state: GameState,
    private changed: () => void,
  ) {
    const preferHuman = showdowns[state.game]?.ready.spectator
    const available =
      isReady(state.phase) &&
      state.players.find((p) => !state.ready.includes(p.id) && (!preferHuman || p.id !== state.genie))
    this.current = (available || state.players[0]).id
    this.seats = seatSession(screen, state, {
      changed,
      selected: () => this.current,
      receive: (packet) => this.receive?.(packet),
    })
  }

  // Restore at Ready so the host, phones and minigame all see the same roster.
  withGenieMask(mask: Mask) {
    const game = this.game
    if (!game.genie || !isReady(game.phase) || game.cue || (game.genieMask ?? defaultMask) === mask)
      return this
    const state = this.seats.session.checkpoint()
    state.players = state.players.map((p) => (p.id === state.genie ? { ...p, mask } : p))
    const next = new DemoTable(this.screen, state, this.changed)
    next.current = this.current
    return next
  }

  get selected() {
    return this.current
  }
  get botSeats() {
    const bots = new Set(this.seats.ids)
    bots.delete(this.current)
    return bots
  }

  connect = (receive: (packet: HostPacket) => void) => {
    this.receive = receive
    const { session, ids, views, play } = this.seats
    session.start()
    session.connections(ids)
    const timer = setInterval(() => {
      session.tick()
      play()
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
            packet.roundId === views.get(id)?.roundId &&
            isReady(views.get(id)?.phase)
          ) {
            for (const bot of this.botSeats) session.input(bot, packet)
          }
          session.input(id, packet)
        })
      },
      close: () => {
        clearInterval(timer)
        this.receive = undefined
        session.dispose()
      },
    }
  }

  select(id: string) {
    const { views, options, now } = this.seats
    const view = views.get(id)
    if (!this.receive || !view || !isReady(view.phase) || view.ready || id === this.current) return
    this.current = id
    this.receive({ type: 'init', session: view.session, options: structuredClone(options) })
    this.receive({ ...view, now: now() })
    this.changed()
  }
}
