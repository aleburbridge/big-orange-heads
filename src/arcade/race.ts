import { ink } from '../Lettering'
import { colors } from '../colors'
import type { Game, Round, Phone, Options } from '../types'
import { element, photo, side, bonus, requireValue, validateLoss, record } from './shared'
import { penalty } from '../roundEffects'

type Foot = 'left' | 'right'
export type Stride = { foot?: Foot; distance: number; taps: number }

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
  const banner = element(screen, 'div', 'ar-heading')
  element(banner, 'b', '', 'First to ' + c.trackUnits + ' wins')
  const watch = element(banner, 'span', 'ar-tag', '0.0 s')
  const field = element(screen, 'div', 'ar-field')
  const track = element(field, 'div', 'ar-track')
  const finish = element(track, 'div', 'ar-finish')
  element(finish, 'b', 'ar-goal', 'Finish')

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
      const label = element(lane, 'div', 'ar-lane-id')
      element(label, 'span', 'ar-number', String(index + 1)).style.backgroundColor = colors[index]
      element(label, 'strong', '', player.name)
      const path = element(lane, 'div', 'ar-path')
      const line = element(path, 'div', 'ar-line')
      const horse = element(line, 'div', 'ar-horse')
      photo(horse, 'horse', 'ar-steed')
      if (genie) photo(label, 'saturn', 'ar-crown')
      else if (player.hasOrangeHead) photo(label, 'orange', 'ar-crown')
      const score = element(lane, 'strong', 'ar-distance')
      function update(resync = false) {
        score.textContent = String(state.distance)
        line.style.width = (state.distance / c.trackUnits) * 100 + '%'
        horse.classList.toggle('ar-rise', state.foot === 'right')
        r.send(player.id, { ...state, resync, lead: distance, gallop: advantage === 'gallop' })
      }
      update()
      return [player.id, { player, state, update, advantage }] as const
    }),
  )

  let closed = false,
    paused = false,
    frame = 0
  function tick() {
    if (closed) return
    if (!paused) watch.textContent = (r.now() / 1000).toFixed(1) + ' s'
    frame = requestAnimationFrame(tick)
  }
  tick()

  return {
    reconnect(id: string) {
      lanes.get(id)?.update(true)
    },
    paused(value: boolean) {
      paused = value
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
      if (state.distance < c.trackUnits) return
      closed = true
      r.result?.(player.name + ' crossed first in ' + (r.now() / 1000).toFixed(1) + 's')
      r.finish(side(r, player), penalty(r, c))
    },
    stop() {
      closed = true
      cancelAnimationFrame(frame)
      screen.remove()
    },
  }
}

function controller(phone: Phone) {
  const c = phone.options.minigames.horseRace
  const panel = element(phone.root, 'div', 'ar ar-pad')
  panel.hidden = true
  const banner = element(panel, 'div', 'ar-heading')
  const hint = element(banner, 'b', '', 'Get ready')
  const count = element(banner, 'span', 'ar-tag', '0 / ' + c.trackUnits)
  const progress = element(panel, 'progress', 'ar-meter')
  progress.max = c.trackUnits
  progress.value = 0
  const mount = element(panel, 'div', 'ar-mount')
  photo(mount, 'horse', 'ar-steed')
  const buttons = element(panel, 'div', 'ar-hooves')
  const info = element(panel, 'p', 'ar-note')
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
    element(button, 'span', 'ar-shoe').ariaHidden = 'true'
    ink(element(button, 'strong', ''), foot === 'left' ? 'Left' : 'Right')
    function press() {
      if (!started || paused || stopped || last === foot) return
      last = foot
      mount.classList.toggle('ar-rise', foot === 'right')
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
      paint()
    },
    receive(message: unknown) {
      if (!record(message) || stopped) return
      const state = message as Stride & { lead: number; gallop: boolean; resync: boolean }
      panel.hidden = false
      started = true
      if (taps <= state.taps || paused || state.resync) {
        last = state.foot
        taps = state.taps
      }
      count.textContent = state.distance + ' / ' + c.trackUnits
      progress.value = state.distance
      info.textContent = [
        'Alternate hooves.',
        state.lead ? 'Head start +' + state.lead + '.' : '',
        state.gallop ? 'Every sixth tap counts twice.' : '',
      ]
        .filter(Boolean)
        .join(' ')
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
  instructions: 'Tap left and right in turn. Start on either hoof. First horse across the line wins.',
  modifierOptions: () => [
    { id: 'flying-start', label: 'Start ⅛ of a track ahead' },
    { id: 'gallop', label: 'Double every sixth step' },
  ],
  validate,
  start,
  controller,
}
