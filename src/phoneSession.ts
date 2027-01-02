import { minigames } from './catalog'
import { isLive, isReady, type HostPacket, type Snapshot } from './messages'
import type { PhoneLink } from './net'
import type { Game, Options } from './types'

type Active = {
  roundId: string
  handle: ReturnType<Game['controller']>
  paused: boolean
  setup: 'waiting' | 'ready' | 'failed'
}
export type PhoneScreen = {
  lobby?: Extract<HostPacket, { type: 'lobby' }>
  match?: { view: Snapshot; options: Options; now: () => number; setup?: Active['setup'] }
}

// The same round can mount again after reconnecting. Only the current instance can
// send inputs, finish setup or report a failure, even when the round ID is unchanged.
export function phoneSession(
  root: HTMLElement,
  send: PhoneLink['send'],
  show: (screen: PhoneScreen) => void,
) {
  let init: Extract<HostPacket, { type: 'init' }> | undefined
  let view: Snapshot | undefined
  let synchronized = 0
  let active: Active | undefined

  function now() {
    if (!view) return 0
    return view.now + (view.paused || view.cue ? 0 : performance.now() - synchronized)
  }
  function publish() {
    if (view && init) show({ match: { view, options: init.options, now, setup: active?.setup } })
  }
  function stop() {
    if (!active) return
    const previous = active
    active = undefined
    previous.handle.stop?.()
    root.replaceChildren()
  }
  function clear(lobby?: PhoneScreen['lobby']) {
    stop()
    init = undefined
    view = undefined
    show({ lobby })
  }
  function mount(packet: Snapshot, options: Options) {
    const { roundId, player } = packet
    const genie = player.id === packet.genie
    const round: Active = { roundId, paused: false, setup: 'waiting', handle: {} }
    round.handle = minigames[packet.game].controller(
      {
        root,
        options,
        playerId: player.id,
        now: () =>
          active === round && view && isLive(view.phase) ? Math.max(0, now() - view.roundStart) : 0,
        send(data, delivery) {
          if (active !== round || round.setup !== 'ready' || round.paused || !isLive(view?.phase)) return
          send({ type: 'control', roundId, data }, delivery)
        },
      },
      genie,
    )
    active = round
    void Promise.resolve(round.handle.ready).then(
      () => {
        if (active !== round) return
        round.setup = 'ready'
        publish()
        // A live reconnect needs a new private frame. At Ready the player taps the button.
        if (isLive(view?.phase)) send({ type: 'ready', roundId })
      },
      () => {
        if (active !== round) return
        round.setup = 'failed'
        publish()
      },
    )
    return round
  }
  function receive(packet: HostPacket) {
    switch (packet.type) {
      case 'lobby':
        clear(packet)
        return
      case 'init':
        clear()
        init = packet
        return
      case 'control':
        if (active?.roundId === packet.roundId) active.handle.receive?.(packet.data)
        return
      case 'state': {
        if (!init || init.session !== packet.session) return
        view = packet
        synchronized = performance.now()
        const controlled = isReady(packet.phase) || isLive(packet.phase)
        if (active && (!controlled || active.roundId !== packet.roundId)) stop()
        if (controlled) {
          const round = active ?? mount(packet, init.options)
          const paused = packet.paused || !!packet.cue
          if (round.paused !== paused) {
            round.paused = paused
            round.handle.paused?.(paused)
          }
        }
        publish()
      }
    }
  }
  return { receive, clear }
}
