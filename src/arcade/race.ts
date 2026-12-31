import './race.css'
import type { Game, Round, Phone, Options } from '../types'
import { element, photo, side, bonus, requireValue, validateLoss, record } from './shared'
import { penalty } from '../roundEffects'

type Foot = 'left' | 'right'
export type Stride = { foot?: Foot; distance: number; taps: number }

// The eight silk colors and matching number discs use the same row order.
function row(index: number) {
  return (index / 7) * 100 + '%'
}

function validate(o: Options) {
  const c = o.minigames.horseRace
  validateLoss('horseRace', c)
  for (const key of ['trackUnits', 'unitsPerValidTap'] as const) {
    requireValue('horseRace.' + key, Number.isSafeInteger(c[key]) && c[key] > 0)
  }
  for (const key of ['genieLeadPercentPerHuman', 'leadPercentPerStrength'] as const) {
    requireValue('horseRace.' + key, Number.isFinite(c[key]) && c[key] >= 0)
  }
}

function start(r: Round) {
  const c = r.options.minigames.horseRace
  const screen = element(r.screen, 'div', 'ar ar-host ar-race')
  const ribbon = element(screen, 'div', 'ar-ribbon')
  const track = element(screen, 'div', 'ar-track')
  const finish = element(track, 'div', 'ar-finish')
  element(finish, 'b', '', 'GOAL')

  const lanes = new Map(
    r.players.map((player, index) => {
      const genie = player.id === r.genieId
      const advantage = bonus(r, player)
      const strength = Math.max(0, player.stats.strength - r.options.startingStats.strength)
      const lead =
        (genie ? c.genieLeadPercentPerHuman * (r.players.length - 1) : 0) +
        c.leadPercentPerStrength * strength +
        (advantage === 'flying-start' ? 12.5 : 0)
      const distance = Math.round(c.trackUnits * Math.min(0.4, lead / 100))
      const state: Stride = { distance, taps: 0 }
      const lane = element(track, 'div', genie ? 'ar-lane ar-genie' : 'ar-lane')
      const marker = element(ribbon, 'span', 'ar-bib')
      marker.style.backgroundPositionY = row(index)
      const horse = element(lane, 'div', 'ar-horse')
      const sprite = element(horse, 'span', 'ar-steed')
      if (!genie) sprite.style.backgroundPositionY = row(index)
      sprite.style.animationDelay = -index * 0.09 + 's'
      const label = element(horse, 'div', 'ar-lane-id')
      const bib = element(label, 'span', 'ar-bib')
      bib.style.backgroundPositionY = row(index)
      bib.ariaLabel = 'Horse ' + (index + 1)
      if (!genie && player.hasOrangeHead) photo(label, 'orange', 'ar-head').ariaLabel = 'Orange head'
      element(label, 'strong', '', player.name)
      const score = element(label, 'span', 'ar-distance')
      function update(resync = false) {
        score.textContent = String(state.distance)
        horse.style.left = (1 - state.distance / c.trackUnits) * 100 + '%'
        r.send(player.id, {
          ...state,
          resync,
          number: index + 1,
          lead: distance,
          gallop: advantage === 'gallop',
        })
      }
      update()
      return [player.id, { player, state, update, advantage, marker }] as const
    }),
  )

  // Rank left to right. Reserve one marker width for each horse, including ties.
  function standings() {
    const order = Array.from(lanes.values()).sort((a, b) => b.state.distance - a.state.distance)
    order.forEach(({ marker, state }, place) => {
      const remaining = 1 - state.distance / c.trackUnits
      marker.style.left = `calc(${100 * remaining}% + ${place - remaining * order.length}em)`
    })
  }
  standings()

  let closed = false,
    paused = false

  return {
    reconnect(id: string) {
      lanes.get(id)?.update(true)
    },
    paused(value: boolean) {
      paused = value
      screen.classList.toggle('ar-frozen', paused || closed)
      if (!value) for (const lane of lanes.values()) lane.update(true)
    },
    input(id: string, message: unknown) {
      const lane = lanes.get(id)
      if (paused || closed || !lane || !record(message)) return
      const { state, player, update, advantage } = lane
      const { foot, tap } = message
      if ((foot !== 'left' && foot !== 'right') || foot === state.foot || tap !== state.taps + 1) return
      state.foot = foot
      state.taps++
      const extra = advantage === 'gallop' && state.taps % 6 === 0
      state.distance = Math.min(c.trackUnits, state.distance + c.unitsPerValidTap * (extra ? 2 : 1))
      update()
      standings()
      if (state.distance < c.trackUnits) return
      closed = true
      screen.classList.toggle('ar-frozen', true)
      r.result?.(player.name + ' crossed first in ' + (r.now() / 1000).toFixed(1) + 's')
      r.finish(side(r, player), penalty(r, c))
    },
    stop() {
      closed = true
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
      if (event.button === 0) press()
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
  instructions: '',
  modifierOptions: () => [
    { id: 'flying-start', label: 'Start ⅛ of a track ahead' },
    { id: 'gallop', label: 'Double every sixth step' },
  ],
  validate,
  start,
  controller,
}
