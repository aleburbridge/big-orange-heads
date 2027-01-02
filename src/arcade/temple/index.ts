import type { Phone } from '../../types'
import type { Showdown } from '../../showdown/types'
import { fixedSteps, periodicDelivery, reconnectSeat, runRound } from '../../roundLoop'
import { targetController } from './target'
import { element } from '../shared'
import { finish } from './course'
import { artReady, describe, draw, drawXp, preload } from './draw'
import { createRace, endTicks, hz, type Frame } from './match'
import { cutaways } from './media'
import { controller } from './phone'
import './style.css'

export function startTemple(round: Showdown) {
  const race = createRace(round)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const film = cutaways(reduced, !round.silent)
  preload()
  const board = element(round.screen, 'div', 'temple-board')
  board.style.setProperty('--seats', String(race.seats.length))
  const panels = race.seats.map((seat) => {
    const panel = element(board, 'section', 'temple-seat')
    const canvas = element(panel, 'canvas', 'temple-view')
    canvas.width = 240
    canvas.height = 427
    canvas.setAttribute('aria-hidden', 'true')
    const ctx = canvas.getContext('2d', { alpha: false })!
    const header = element(panel, 'header', '')
    element(header, 'strong', '', seat.name)
    const status = element(panel, 'footer', '')
    const meter = element(status, 'canvas', 'temple-xp')
    meter.width = 324
    meter.height = 38
    meter.setAttribute('aria-hidden', 'true')
    const xp = meter.getContext('2d')!
    const bar = element(header, 'i', '')
    return { panel, seat, ctx, xp, bar, lastXp: -1 }
  })
  const result = element(board, 'strong', 'temple-result')
  result.hidden = true
  const step = fixedSteps(round, hz, race, race.step, endTicks)
  let lastSent = 0,
    lastDraw = -Infinity
  type Seat = (typeof race.seats)[number]
  function send(seat: Seat) {
    round.send(seat.id, race.frame(seat), 'reliable')
  }
  function sendGenie(delivery: 'fast' | 'reliable' = 'reliable') {
    if (round.genieId) round.send(round.genieId, race.genieFrame(), delivery)
  }
  function advance() {
    const wasPlaying = !race.winner
    step()
    if (wasPlaying && race.first) {
      result.textContent = race.first.name + ' becomes Genie!'
      sendGenie()
      result.hidden = false
      for (const seat of race.seats) send(seat)
    }
  }
  function frame() {
    advance()
    if (race.first && race.ending >= endTicks) return race.first.id
    // The wall and the phones run at different rates. Share a runner's
    // snapshot when both need the same simulation tick.
    const publish = !race.winner && periodicDelivery(race.tick, lastSent, hz, 4)
    const paint = race.tick + race.ending - lastDraw >= 2 && artReady()
    if (publish || paint) {
      const frames = race.seats.map(race.frame)
      if (publish) {
        // Preserve the impact even if a runner misses a movement packet.
        const impact = frames[0].anvil?.impact
        const struck = impact !== undefined && lastSent < impact && race.tick >= impact
        const delivery = struck ? 'reliable' : publish
        race.seats.forEach((seat, i) => round.send(seat.id, frames[i], delivery))
        sendGenie(delivery)
        lastSent = race.tick
      }
      if (paint) drawBoard(frames)
    }
  }
  function drawBoard(frames: Frame[]) {
    const alreadyFinished = race.winner && lastDraw >= race.tick
    lastDraw = race.tick + race.ending
    const clip = film.image(frames.find((f) => f.won) ?? frames[0])
    for (const [i, view] of panels.entries()) {
      const f = frames[i]
      if (alreadyFinished && !f.won) continue
      const { panel, seat, ctx, xp, bar } = view
      draw(ctx, race.course, f, reduced.matches, true, f.winner && !f.won ? undefined : clip)
      panel.classList.toggle('temple-first', f.won)
      const label = seat.name + ' · ' + describe(f)
      if (panel.ariaLabel !== label) panel.ariaLabel = label
      if (view.lastXp !== f.xp) {
        drawXp(xp, f.xp, true)
        view.lastXp = f.xp
      }
      bar.style.transform = 'scaleX(' + f.distance / finish + ')'
    }
  }
  const reconnect = reconnectSeat(race.seats, race.reset, send)
  for (const seat of race.seats) send(seat)
  sendGenie()
  return runRound({
    frame,
    finish: (winner) => round.finish({ winner }),
    input(id, data) {
      advance()
      // An accepted lane choice starts the warning now, even if the host
      // won't draw or publish movement again for several ticks.
      if (race.input(id, data)) {
        lastSent = race.tick
        for (const seat of race.seats) send(seat)
        sendGenie()
      }
    },
    reconnect(id) {
      reconnect(id)
      if (id === round.genieId) {
        race.resetGenie()
        sendGenie()
      }
    },
    paused(value) {
      for (const seat of race.seats) {
        race.reset(seat)
        send(seat)
      }
      race.resetGenie()
      sendGenie()
      if (value) film.pause()
    },
    stop() {
      film.stop()
      board.remove()
    },
  })
}

export function templeController(phone: Phone, genie: boolean) {
  return genie ? targetController(phone) : controller(phone)
}
