import type { Showdown } from '../../showdown/types'
import { targetController } from './target'
import { element } from '../shared'
import { finish } from './course'
import { artReady, describe, draw, drawXp, preload } from './draw'
import { createRace, endTicks, hz } from './match'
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
    return { panel, seat, ctx, xp, bar }
  })
  const result = element(board, 'strong', 'temple-result')
  result.hidden = true
  let paused = false,
    stopped = false,
    raf = 0,
    lastSent = 0,
    lastDraw = -Infinity
  type Seat = (typeof race.seats)[number]
  function send(seat: Seat, fast = false) {
    round.send(seat.id, race.frame(seat), fast ? 'fast' : 'reliable')
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    const wasPlaying = !race.winner
    while (race.tick + race.ending < until && race.ending < endTicks) race.step()
    if (wasPlaying && race.first) {
      result.textContent = race.first.name + ' becomes Genie!'
      round.send(round.genieId, race.genieFrame())
      result.hidden = false
      for (const seat of race.seats) send(seat)
    }
  }
  function loop() {
    if (stopped || paused) return
    advance()
    if (race.first && race.ending >= endTicks) {
      stopped = true
      round.finish({ winner: race.first.id })
      return
    }
    if (!race.winner && race.tick - lastSent >= 4) {
      for (const seat of race.seats) send(seat, Math.floor(race.tick / hz) === Math.floor(lastSent / hz))
      round.send(
        round.genieId,
        race.genieFrame(),
        Math.floor(race.tick / hz) === Math.floor(lastSent / hz) ? 'fast' : 'reliable',
      )
      lastSent = race.tick
    }
    // The wall of runners has its own render cadence. Simulate and send at
    // the same rate regardless of how many views the host has to draw.
    if (race.tick + race.ending - lastDraw >= 2 && artReady()) {
      const alreadyFinished = race.winner && lastDraw >= race.tick
      lastDraw = race.tick + race.ending
      const clip = film.image(race.frame(race.first ?? race.seats[0]))
      for (const { panel, seat, ctx, xp, bar } of panels) {
        const f = race.frame(seat)
        if (alreadyFinished && !f.won) continue
        draw(ctx, race.course, f, reduced.matches, true, f.winner && !f.won ? undefined : clip)
        panel.classList.toggle('temple-first', f.won)
        panel.setAttribute('aria-label', seat.name + ' · ' + describe(f))
        drawXp(xp, f.xp, true)
        bar.style.transform = 'scaleX(' + f.distance / finish + ')'
      }
    }
    raf = requestAnimationFrame(loop)
  }
  function sync(seat: Seat) {
    race.reset(seat)
    send(seat)
  }
  for (const seat of race.seats) send(seat)
  round.send(round.genieId, race.genieFrame())
  raf = requestAnimationFrame(loop)
  return {
    input(id: string, data: unknown) {
      if (stopped || paused) return
      advance()
      race.input(id, data)
    },
    reconnect(id: string) {
      const seat = race.seats.find((p) => p.id === id)
      if (seat && !stopped) sync(seat)
      if (id === round.genieId) round.send(id, race.genieFrame())
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      for (const seat of race.seats) sync(seat)
      race.resetGenie()
      round.send(round.genieId, race.genieFrame())
      if (paused) film.pause()
      else raf = requestAnimationFrame(loop)
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      film.stop()
      board.remove()
    },
  }
}

export const templeController = (genie: boolean) => (genie ? targetController : controller)
