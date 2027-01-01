import { penaltyWish, pick, wish } from '../../wishes'
import type { Game, Round } from '../../types'
import { element, requireValue } from '../shared'
import { createMatch, endingTicks, hz, type Frame } from './match'
import { controller } from './phone'
import { display } from './view'
import { soundBank } from './audio'
import './style.css'

function start(round: Round) {
  const game = createMatch(round)
  const { state: s } = game
  const canvas = element(round.screen, 'canvas', 'penguin-field')
  const view = display(canvas, round.silent ? round.screen : undefined)
  const audio = round.silent ? undefined : soundBank()
  let scene: Frame | undefined
  let raf = 0,
    paused = false,
    stopped = false,
    lastSent = 0
  function broadcast(periodic = false) {
    const arena = game.snapshot()
    const fast = periodic && Math.floor(s.tick / hz) === Math.floor(lastSent / hz)
    for (const p of s.seats)
      round.send(p.id, game.frame(p, arena), fast && (!p.out || p.out <= lastSent) ? 'fast' : 'reliable')
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    const playing = !s.winner
    while (s.tick + s.ending < until && s.ending < endingTicks) game.step()
    for (const cue of s.cues) audio?.play(cue)
    s.cues.clear()
    if (playing && s.winner) broadcast()
  }
  function loop() {
    if (paused || stopped) return
    advance()
    if (s.winner && s.ending >= endingTicks) {
      stopped = true
      round.result?.(s.summary)
      round.finish(s.winner)
      return
    }
    if (!s.winner && s.tick - lastSent >= 3) {
      broadcast(true)
      lastSent = s.tick
    }
    // Keep the same snapshot while the countdown holds. The view still checks
    // for a resize or a newly loaded 3D scene.
    if (scene?.tick !== s.tick || scene.ending !== s.ending) scene = game.frame()
    view.draw(scene)
    raf = requestAnimationFrame(loop)
  }
  broadcast()
  raf = requestAnimationFrame(loop)
  return {
    input(id: string, data: unknown) {
      if (paused || stopped) return
      advance()
      game.input(id, data)
      scene = undefined
    },
    reconnect(id: string) {
      const p = s.seats.find((p) => p.id === id)
      if (p && !stopped) {
        game.reset(p)
        scene = undefined
        round.send(p.id, game.frame(p), 'reliable')
      }
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      for (const p of s.seats) game.reset(p)
      scene = undefined
      broadcast()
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
  twists: [
    pick('classic', 'Classic', 'Push the other side off the ice.'),
    pick('blizzard', 'Blizzard', 'Everyone reloads twice as fast.'),
    pick('launch', 'Thin Ice', 'Snowballs push twice as hard.'),
  ],
  wishes: (side) => [
    wish('common', 'push', ['push'], 'Packed Snow', 'Push opponents 20% harder.'),
    wish('rare', 'reload', ['weapon'], 'Snow Factory', '15% shorter reloads.'),
    wish('common', 'reach', ['weapon', 'pickup'], 'Long Flippers', 'Collect weapons from farther away.'),
    wish('common', 'skate', ['movement'], 'Skates', 'Move 10% faster.'),
    side === 'genie'
      ? penaltyWish('legendary', 'chips', ['push'], 'Ice Chips', 'Push opponents 10% harder.')
      : wish(
          'legendary',
          'loot',
          ['pickup', 'high-iq'],
          'Ice Fishing',
          'Earn 5 IQ each time you pick up a weapon.',
        ),
  ],

  phoneReady: { landscape: true },

  instructions: 'Move with your left thumb. Aim and throw with your right. Collect a weapon, then tap Use.',
  readyCue: ({ minigames: { penguins: c } }) => c.durationSeconds + 's · Genie reloads twice as fast',
  validate(options) {
    const c = options.minigames.penguins

    requireValue('penguins.durationSeconds', Number.isFinite(c.durationSeconds) && c.durationSeconds >= 1)
    requireValue('penguins.reloadSeconds', Number.isFinite(c.reloadSeconds) && c.reloadSeconds >= 2 / hz)
  },
  start,
  controller,
}
