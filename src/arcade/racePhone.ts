import type { Phone } from '../types'
import { element, record } from './shared'
import { horses, genieHorse } from './raceField'

type Picks = {
  choices: number[]
  picked: number
  seats: number
  seconds: number
  horse?: number
}
export type Ticket = Picks | { horse: number; distance: number; place: number; slowed: boolean }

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
  element(panel, 'strong', '', 'Pick a horse on your phone')
  const field = element(panel, 'div', 'ar-lineup')
  horses.forEach((_, i) => entry(element(field, 'div', 'ar-card'), i + 1))
  const count = element(panel, 'span', '')
  return {
    update(picked: number, seats: number, seconds: number) {
      count.textContent =
        'First picked horse across wins  ·  ' + picked + ' / ' + seats + ' picked  ·  ' + seconds + 's'
    },
    stop: () => panel.remove(),
  }
}

export function controller(phone: Phone) {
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
  progress.max = total
  progress.ariaLabel = 'Distance'
  let paused = false,
    stopped = false,
    selected = false
  const buttons: HTMLButtonElement[] = []

  return {
    paused(value: boolean) {
      paused = value
      panel.classList.toggle('ar-frozen', paused)
      for (const button of buttons) button.disabled = paused || selected
    },
    receive(message: unknown) {
      if (!record(message) || stopped) return
      const ticket = message as Ticket
      panel.hidden = false
      if (!ticket.horse && 'choices' in ticket) {
        hint.textContent =
          (ticket.choices.length === 1 ? 'Pick your horse' : 'Pick the winner') + ' · ' + ticket.seconds + 's'
        book.hidden = true
        if (buttons.length) return
        for (const horse of ticket.choices) {
          const button = element(picks, 'button', 'ar-pick')
          button.type = 'button'
          button.disabled = paused
          button.ariaLabel = 'Pick #' + horse + ' ' + horses[horse - 1]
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
        hint.textContent = 'Waiting · ' + ticket.picked + '/' + ticket.seats + ' picked'
      } else {
        book.classList.toggle('ar-slowed', ticket.slowed)
        hint.textContent = ticket.slowed ? 'Missed hurdle!' : 'Watch the race!'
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
