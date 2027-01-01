import { copies, penaltyWish, pick } from '../wishes'
import './race.css'
import type { Game, Round, Phone, Options } from '../types'
import { element, side, requireValue, record } from './shared'
import { broadcast } from './raceBroadcast'

type Foot = 'left' | 'right'
export type Stride = { foot?: Foot; distance: number; taps: number }

// The eight silk colors and matching number discs use the same row order.
function row(index: number) {
  return (index / 7) * 100 + '%'
}

function validate(o: Options) {
  const c = o.minigames.horseRace

  for (const key of ['trackUnits', 'unitsPerValidTap'] as const) {
    requireValue('horseRace.' + key, Number.isSafeInteger(c[key]) && c[key] > 0)
  }
  for (const key of ['genieLeadPercentPerHuman'] as const) {
    requireValue('horseRace.' + key, Number.isFinite(c[key]) && c[key] >= 0)
  }
}

function start(r: Round) {
  const c = r.options.minigames.horseRace
  const screen = element(r.screen, 'div', 'ar ar-host ar-race')
  const field = new Map(
    r.players.map((player, index) => {
      const genie = player.id === r.genieId

      const count = (id: string) => copies(player.wishIds, id)
      const lead =
        (genie ? c.genieLeadPercentPerHuman * (r.players.length - 1) : 0) + 12.5 * count('flying-start')
      const distance = Math.round(c.trackUnits * Math.min(0.4, lead / 100))
      const state: Stride = { distance, taps: 0 }
      function update(resync = false) {
        r.send(player.id, {
          ...state,
          resync,
          number: index + 1,
          lead: distance,
        })
      }
      update()
      return [player.id, { player, state, update, count }] as const
    }),
  )

  const tv = broadcast(screen, Array.from(field.values()), r.genieId, c.trackUnits, r.now, r.roundNumber)

  let closed = false,
    paused = false

  return {
    reconnect(id: string) {
      field.get(id)?.update(true)
    },
    paused(value: boolean) {
      paused = value
      tv?.pause(paused || closed)
      if (!value) for (const entry of field.values()) entry.update(true)
    },
    input(id: string, message: unknown) {
      const entry = field.get(id)
      if (paused || closed || !entry || !record(message)) return
      const { state, player, update, count } = entry
      const { foot, tap } = message
      if ((foot !== 'left' && foot !== 'right') || foot === state.foot || tap !== state.taps + 1) return
      state.foot = foot
      state.taps++

      const extra =
        (state.taps % 6 === 0 ? count('gallop') : 0) +
        (state.taps % 12 === 0 ? count('dark') : 0) +
        (state.taps <= 6 ? count('gate') : 0) +
        (state.distance >= c.trackUnits * 0.75 && state.taps % 2 === 0 ? count('finish') : 0)
      const stride = c.unitsPerValidTap * (r.twist === 'sprint' ? 2 : 1)
      state.distance = Math.min(c.trackUnits, state.distance + stride * (1 + extra))
      if (state.taps === 20 && count('pace')) r.adjustIq(id, 5 * count('pace'))
      update()
      tv?.update()
      if (state.distance < c.trackUnits) return
      closed = true
      r.result?.(player.name + ' crossed first in ' + (r.now() / 1000).toFixed(1) + 's')
      r.finish(side(r, player))
    },
    stop() {
      closed = true
      tv?.stop()
      screen.remove()
    },
  }
}

function controller(phone: Phone) {
  const c = phone.options.minigames.horseRace
  const panel = element(phone.root, 'div', 'ar ar-race-pad')
  panel.hidden = true
  const book = element(panel, 'div', 'ar-book')
  const title = element(book, 'div', 'ar-entry')
  const bib = element(title, 'span', 'ar-bib')
  element(title, 'strong', '', '中山　HORSE RACE')
  const mount = element(book, 'div', 'ar-mount')
  const runner = element(mount, 'span', 'ar-steed')
  const stats = element(book, 'div', 'ar-stats')
  element(stats, 'span', '', '歩数')
  const count = element(stats, 'span', 'ar-tag', '0 / ' + c.trackUnits)
  const progress = element(book, 'progress', 'ar-meter')
  progress.max = c.trackUnits
  progress.value = 0
  progress.ariaLabel = 'Distance'
  const hint = element(panel, 'b', 'ar-hint', 'Get ready')
  const buttons = element(panel, 'div', 'ar-hooves')
  let last: Foot | undefined,
    taps = 0,
    started = false,
    paused = false,
    stopped = false
  function paint() {
    hint.textContent = !started
      ? 'Get ready'
      : !last
        ? 'Tap either hoof'
        : last === 'left'
          ? 'Right hoof!'
          : 'Left hoof!'
    for (const [foot, button] of controls) {
      button.classList.toggle('ar-next', foot !== last && started)
      button.disabled = !started || paused || stopped
    }
  }
  const controls = (['left', 'right'] as const).map((foot) => {
    const button = element(buttons, 'button', 'ar-hoof')
    button.type = 'button'
    button.ariaLabel = foot === 'left' ? 'Left hoof' : 'Right hoof'
    element(button, 'strong', '', foot === 'left' ? 'Left' : 'Right')
    function press() {
      if (!started || paused || stopped || last === foot) return
      last = foot
      paint()
      phone.send({ foot, tap: ++taps })
    }
    button.onpointerdown = (event) => {
      if (event.button === 0) {
        event.preventDefault()
        press()
      }
    }
    button.onclick = (event) => {
      if (event.detail === 0) press()
    }
    return [foot, button] as const
  })
  paint()
  return {
    paused(value: boolean) {
      paused = value
      panel.classList.toggle('ar-frozen', paused)
      paint()
    },
    receive(message: unknown) {
      if (!record(message) || stopped) return
      const state = message as Stride & { resync: boolean; number?: number }
      const silk = row((state.number ?? 1) - 1)
      bib.style.backgroundPositionY = runner.style.backgroundPositionY = silk
      bib.ariaLabel = 'Horse ' + (state.number ?? 1)
      panel.hidden = false
      started = true
      if (taps <= state.taps || paused || state.resync) {
        last = state.foot
        taps = state.taps
      }
      count.textContent = state.distance + ' / ' + c.trackUnits
      progress.value = state.distance
      paint()
    },
    stop() {
      stopped = true
      panel.remove()
    },
  }
}

export const horseRace: Game = {
  title: 'Horse Race',

  instructions: 'Alternate left and right hooves to reach the finish first.',
  twists: [
    pick('classic', 'Classic', 'Race the full distance.'),
    pick('sprint', 'Sprint', 'Every stride covers double distance.'),
  ],
  wishes: (side) => [
    pick('flying-start', 'Flying Start', 'Start ⅛ of the track ahead, up to 40% total.'),
    pick('gallop', 'Gallop', 'Gain a stride every six taps.'),
    pick('gate', 'Gate Crasher', 'Gain a stride on each of your first six taps.'),
    pick('finish', 'Photo Finish', 'Gain a stride every other tap in the last quarter.'),
    side === 'genie'
      ? penaltyWish('dark', 'Dark Horse', 'Gain a stride every twelve taps.')
      : pick('pace', 'Pace Notes', 'Earn 5 IQ on your twentieth tap.'),
  ],

  validate,
  start,
  controller,
}
