import { games } from '../catalog'
import type { GameState } from '../gameState'
import { isLive, type HostPacket, type Snapshot } from '../messages'
import { Session } from '../session'
import type { Random } from '../types'
import { DemoBot } from './bots'

type Controller = {
  selected: () => string
  receive: (packet: HostPacket) => void
  changed: () => void
}
type Preview = { example: number; random: Random; clock: () => number }

// Both demo modes use private phone snapshots. Only a solo table has a local controller.
export function seatSession(screen: HTMLElement, state: GameState, mode: Controller | Preview) {
  const phone = 'selected' in mode ? mode : undefined
  const preview = 'example' in mode ? mode : undefined
  const bots = new Map(
    state.players.map(({ id }, i) => [id, new DemoBot(i, preview?.example, preview?.random)]),
  )
  const ids = new Set(bots.keys())
  const views = new Map<string, Snapshot>()
  const options = phone ? structuredClone(state.options) : state.options
  const session = new Session(state, {
    games,
    screen,
    roundScreens: true,
    ...(preview && { silent: true, random: preview.random, clock: preview.clock }),
    changed: phone?.changed ?? (() => {}),
    send(id, packet) {
      const copy = phone && packet.type === 'control' ? structuredClone(packet) : packet
      if (copy.type === 'state') views.set(id, copy)
      if (phone && id === phone.selected()) phone.receive(copy)
      else if (copy.type === 'control') bots.get(id)?.receive(copy.roundId, copy.data)
    },
  })
  const { now } = session.view()
  function play() {
    // Each preview frame has one timestamp. A solo choice may advance the match between seats.
    const time = preview ? now() : undefined
    for (const [id, bot] of bots) {
      const view = views.get(id)
      if (!view || id === phone?.selected() || (preview && !isLive(view.phase))) continue
      bot.tick(view, options, time ?? now(), (input) => session.input(id, input))
    }
  }
  return { session, ids, views, options, now, play }
}
