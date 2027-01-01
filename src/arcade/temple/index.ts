import type { Game, Round } from '../../types'
import { penalty } from '../../roundEffects'
import { element, requireValue, validateLoss } from '../shared'
import { finish } from './course'
import { artReady, describe, draw, drawXp, preload } from './draw'
import { createRace, endTicks, hz } from './match'
import { cutaways } from './media'
import { controller } from './phone'
import './style.css'

function start(round: Round) {
  const race = createRace(round)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const film = cutaways(reduced)
  preload()
  const board = element(round.screen, 'div', 'temple-board')
  board.style.setProperty('--seats', String(race.seats.length))
  const panels = race.seats.map((seat) => {
    const panel = element(board, 'section', 'temple-seat')
    if (seat.genie) panel.classList.add('temple-genie')
    const canvas = element(panel, 'canvas', 'temple-view')
    canvas.width = 240
    canvas.height = 427
    canvas.setAttribute('aria-hidden', 'true')
    const ctx = canvas.getContext('2d', { alpha: false })!
    const header = element(panel, 'header', '')
    if (seat.genie) element(header, 'b', '', 'Genie')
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
      result.textContent = race.tied
        ? 'Humans reached the fish together'
        : race.first.name + ' reached the fish · ' + (race.winner === 'genie' ? 'Genie wins' : 'Humans win')
      result.hidden = false
      for (const seat of race.seats) send(seat)
    }
  }
  function loop() {
    if (stopped || paused) return
    advance()
    if (race.first && race.ending >= endTicks) {
      const f = race.frame(race.first)
      stopped = true
      round.result?.(
        race.tied
          ? 'Humans reached the fish together'
          : race.first.name + ' reached the fish first with ' + f.xp + ' XP',
      )
      round.finish(race.winner!, penalty(round, round.options.minigames.templeRun))
      return
    }
    if (!race.winner && race.tick - lastSent >= 4) {
      for (const seat of race.seats) send(seat, Math.floor(race.tick / hz) === Math.floor(lastSent / hz))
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
        panel.setAttribute('aria-label', seat.name + (seat.genie ? ' · Genie' : '') + ' · ' + describe(f))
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
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      for (const seat of race.seats) sync(seat)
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

export const templeRun: Game = {
  title: 'Temple Run',
  wheelLabel: 'Temple',
  bestOf: 1,
  instructions:
    'Race to the fish. Follow XP for speed. Swipe sideways around shadows, up over lava, down under arrows.',
  readyCue: ({ minigames: { templeRun: c } }) =>
    c.extraSpeedPerHuman
      ? 'Genie starts faster' + (c.pickupRangePerStrength ? ' · Strength attracts XP' : '')
      : undefined,
  validate(options) {
    const c = options.minigames.templeRun
    validateLoss('templeRun', c)
    requireValue(
      'templeRun.blocksPerSecond',
      Number.isFinite(c.blocksPerSecond) && c.blocksPerSecond >= 5 && c.blocksPerSecond <= 8,
    )
    requireValue(
      'templeRun.extraSpeedPerHuman',
      Number.isFinite(c.extraSpeedPerHuman) &&
        c.extraSpeedPerHuman >= 0 &&
        c.blocksPerSecond + 7 * c.extraSpeedPerHuman <= 10,
    )
    // Up to 15 boosts at the fastest supported start (10 blocks/s).
    requireValue(
      'templeRun.speedPerLevel',
      Number.isFinite(c.speedPerLevel) && c.speedPerLevel >= 0 && c.speedPerLevel <= 0.05,
    )
    requireValue(
      'templeRun.pickupRangePerStrength',
      Number.isFinite(c.pickupRangePerStrength) &&
        c.pickupRangePerStrength >= 0 &&
        c.pickupRangePerStrength <= 1,
    )
  },
  start,
  controller,
}
