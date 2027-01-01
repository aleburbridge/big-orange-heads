import type { Game, Round } from '../../types'
import { penalty } from '../../roundEffects'
import { element, requireValue, validateLoss } from '../shared'
import { createMatch, endingTicks, hz } from './match'
import { controller } from './phone'
import { display } from './view'
import { soundBank } from './audio'
import './style.css'

function start(round: Round) {
  const game = createMatch(round)
  const { state: s } = game
  const canvas = element(round.screen, 'canvas', 'penguin-field')
  const view = display(canvas)
  const audio = soundBank()
  let raf = 0,
    paused = false,
    stopped = false,
    lastSent = 0
  type Seat = (typeof s.seats)[number]
  function send(p: Seat, fast = false) {
    round.send(p.id, game.frame(p), fast ? 'fast' : 'reliable')
  }
  function sync(p: Seat) {
    game.reset(p)
    send(p)
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    const playing = !s.winner
    while (s.tick + s.ending < until && s.ending < endingTicks) game.step()
    for (const cue of s.cues) audio?.play(cue)
    s.cues.clear()
    if (playing && s.winner) for (const p of s.seats) send(p)
  }
  function loop() {
    if (paused || stopped) return
    advance()
    if (s.winner && s.ending >= endingTicks) {
      stopped = true
      round.result?.(s.summary)
      round.finish(s.winner, penalty(round, round.options.minigames.penguins))
      return
    }
    if (!s.winner && s.tick - lastSent >= 3) {
      for (const p of s.seats)
        send(p, Math.floor(s.tick / hz) === Math.floor(lastSent / hz) && (!p.out || p.out <= lastSent))
      lastSent = s.tick
    }
    view.draw(game.frame())
    raf = requestAnimationFrame(loop)
  }
  for (const p of s.seats) send(p)
  raf = requestAnimationFrame(loop)
  return {
    input(id: string, data: unknown) {
      if (paused || stopped) return
      advance()
      game.input(id, data)
    },
    reconnect(id: string) {
      const p = s.seats.find((p) => p.id === id)
      if (p && !stopped) sync(p)
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      for (const p of s.seats) sync(p)
      audio?.pause(value)
      if (!paused) raf = requestAnimationFrame(loop)
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      view.stop()
      audio?.stop()
      canvas.remove()
    },
  }
}
export const penguins: Game = {
  title: 'Penguin’s Arena',
  wheelLabel: 'Penguins',
  phoneReady: { landscape: true },
  bestOf: 1,
  instructions:
    'Move with your left thumb. Aim and throw with your right. Walk over a weapon to use it next.',
  readyCue: ({ minigames: { penguins: c } }) =>
    c.durationSeconds +
    's · Genie reloads 2× faster · +' +
    c.knockbackPercentPerStrength +
    '% push per Strength',
  validate(options) {
    const c = options.minigames.penguins
    validateLoss('penguins', c)
    requireValue('penguins.durationSeconds', Number.isFinite(c.durationSeconds) && c.durationSeconds >= 1)
    requireValue('penguins.reloadSeconds', Number.isFinite(c.reloadSeconds) && c.reloadSeconds >= 2 / hz)
    requireValue(
      'penguins.knockbackPercentPerStrength',
      Number.isFinite(c.knockbackPercentPerStrength) && c.knockbackPercentPerStrength > 0,
    )
  },
  start,
  controller,
}
