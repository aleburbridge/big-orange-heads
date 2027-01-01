import type { Phone } from '../types'
import { element, record } from './shared'
import { horses, genieHorse, type Slow } from './raceField'
import { applySilks } from './raceSilks'

type Picks = {
  choices: number[]
  picked: number
  seats: number
  predicting: boolean
  horse?: number
}
type Live = {
  horse: number
  distance: number
  place: number
  slowed: boolean
  cause?: Slow
  nitro: number
  peels: number
  targets: number[]
  rocket: boolean
  banana: boolean
}
export type Ticket = (Picks | Live) & { prediction?: number }

// The field, racing silks and number discs use matching one-based bibs.
function row(number: number) {
  return ((number - 1) / 7) * 100 + '%'
}

function entry(parent: HTMLElement, number: number) {
  const title = element(parent, 'div', 'ar-entry')
  element(title, 'span', 'ar-bib').style.backgroundPositionY = row(number)
  element(title, 'strong', '', horses[number - 1])
  const mount = element(parent, 'div', 'ar-mount')
  const runner = element(mount, 'span', 'ar-steed')
  if (number === genieHorse) runner.className += ' ar-genie-horse'
  else runner.style.backgroundPositionY = row(number)
}

export function paddock(screen: HTMLElement) {
  const panel = element(screen, 'div', 'ar-paddock')
  element(panel, 'strong', '', 'Humans pick the winner · Genie predicts last')
  const field = element(panel, 'div', 'ar-lineup')
  horses.forEach((_, i) => entry(element(field, 'div', 'ar-card'), i + 1))
  const count = element(panel, 'span', '')
  return {
    update(picked: number, seats: number) {
      count.textContent = 'Genie rides #2  ·  ' + picked + ' / ' + seats + ' picked'
    },
    stop: () => panel.remove(),
  }
}

export function controller(phone: Phone) {
  applySilks(phone.root.parentElement)
  const total = phone.options.minigames.horseRace.trackUnits
  const panel = element(phone.root, 'div', 'ar ar-race-pad')
  panel.hidden = true
  const hint = element(panel, 'b', 'ar-hint')
  const picks = element(panel, 'div', 'ar-picks')
  const book = element(panel, 'div', 'ar-book')
  const stats = element(book, 'div', 'ar-stats')
  const place = element(stats, 'span', '')
  const count = element(stats, 'span', 'ar-tag')
  const progress = element(book, 'progress', 'ar-meter')
  const actions = element(panel, 'div', 'ar-actions')
  const nitro = element(actions, 'button', 'ar-nitro')
  const peel = element(actions, 'button', 'ar-peel')
  const aim = element(panel, 'div', 'ar-aim')
  element(aim, 'strong', '', 'Throw a peel at…')
  aim.hidden = actions.hidden = true
  const targets = horses.map((name, i) => {
    const button = element(aim, 'button', 'ar-target', '#' + (i + 1) + ' ' + name)
    button.onclick = () => {
      if (!stopped && !paused && !aim.hidden && live?.targets.includes(i + 1)) {
        phone.send({ peel: i + 1, peels: live.peels })
        targetMode(false)
      }
    }
    return button
  })
  const cancel = element(aim, 'button', 'ar-cancel', 'Cancel')
  let live: Live | undefined
  function targetMode(open: boolean) {
    aim.hidden = !open
    actions.inert = open
    peel.setAttribute('aria-expanded', String(open))
    if (open) targets.find((b) => !b.disabled)?.focus()
    else peel.focus()
  }
  peel.onclick = () => {
    if (!stopped && !paused && live?.targets.length) targetMode(true)
  }
  cancel.onclick = () => targetMode(false)
  aim.onkeydown = (e) => {
    if (e.key === 'Escape') targetMode(false)
  }
  nitro.onclick = () => {
    if (!paused && !stopped && live?.nitro) phone.send({ nitro: live.nitro })
  }
  progress.max = total
  progress.ariaLabel = 'Distance'
  let paused = false,
    stopped = false,
    selected = false
  const buttons: HTMLButtonElement[] = []

  return {
    paused(value: boolean) {
      paused = value
      aim.inert = value
      nitro.disabled = peel.disabled = value
      panel.classList.toggle('ar-frozen', paused)
      for (const button of buttons) button.disabled = paused || selected
    },
    receive(message: unknown) {
      if (!record(message) || stopped) return
      const ticket = message as Ticket
      panel.hidden = false
      if (!ticket.horse && 'choices' in ticket) {
        if (buttons.length) return
        hint.textContent = ticket.predicting ? 'Predict last place' : 'Pick the winner'
        if (ticket.predicting) element(hint, 'small', '', 'If you’re right, each human loses 5 IQ.')
        book.hidden = true
        for (const horse of ticket.choices) {
          const button = element(picks, 'button', 'ar-pick')
          button.type = 'button'
          button.disabled = paused
          button.ariaLabel =
            (ticket.predicting ? 'Predict last #' : 'Pick #') + horse + ' ' + horses[horse - 1]
          entry(button, horse)
          button.onclick = () => {
            if (!paused && !selected && !stopped) phone.send({ horse })
          }
          buttons.push(button)
        }
        return
      }
      if (!selected && ticket.horse) {
        selected = true
        picks.remove()
        book.hidden = false
        entry(book, ticket.horse)
        book.append(stats, progress)
        panel.dataset.horse = String(ticket.horse)
        phone.root.parentElement?.style.setProperty('--silk', row(ticket.horse))
      }
      const waiting = 'choices' in ticket
      stats.hidden = progress.hidden = waiting
      if (waiting) {
        hint.textContent =
          (ticket.prediction ? 'Last #' + ticket.prediction : 'Waiting') +
          ' · ' +
          ticket.picked +
          '/' +
          ticket.seats +
          ' picked'
      } else {
        book.classList.toggle('ar-slowed', ticket.slowed)
        live = ticket
        const warning = { hurdle: 'Missed hurdle!', shock: 'Shockwave!', banana: 'Banana slip!' }
        hint.textContent = ticket.cause
          ? warning[ticket.cause]
          : ticket.rocket
            ? 'Nitro boost!'
            : ticket.banana
              ? 'Banana boost!'
              : ticket.prediction
                ? 'Predicted last #' + ticket.prediction
                : 'Watch the race!'
        book.classList.toggle('ar-boosted', ticket.rocket || ticket.banana)
        nitro.hidden = !ticket.nitro
        nitro.textContent = 'Nitro ×' + ticket.nitro
        peel.hidden = !ticket.targets.length
        peel.textContent = 'Peel ×' + ticket.peels
        actions.hidden = nitro.hidden && peel.hidden
        if (peel.hidden && !aim.hidden) targetMode(false)
        targets.forEach((target, i) => {
          target.disabled = !ticket.targets.includes(i + 1)
        })
        place.textContent = ['1st', '2nd', '3rd', '4th'][ticket.place - 1]
        count.textContent = ticket.distance + ' / ' + total
        progress.value = ticket.distance
      }
    },
    stop() {
      stopped = true
      phone.root.parentElement?.style.removeProperty('--silk')
      panel.remove()
    },
  }
}
