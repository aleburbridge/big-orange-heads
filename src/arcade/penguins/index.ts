import type { Showdown } from '../../showdown/types'
import type { Delivery } from '../../types'
import { fixedSteps, periodicDelivery, reconnectSeat, runRound } from '../../roundLoop'
import { element } from '../shared'
import { createMatch, endingTicks, hz, type Frame } from './match'
import { display } from './view'
import { soundBank } from './audio'
import './style.css'

export { penguinController } from './phone'

export function startPenguins(round: Showdown) {
  const game = createMatch(round)
  const { state: s } = game
  const canvas = element(round.screen, 'canvas', 'penguin-field')
  const view = display(canvas, round.silent ? round.screen : undefined)
  const audio = round.silent ? undefined : soundBank()
  let scene: Frame | undefined
  let lastSent = 0
  const step = fixedSteps(round, hz, s, game.step, endingTicks)
  function broadcast(delivery: Delivery = 'reliable') {
    const arena = game.snapshot()
    if (round.genieId) round.send(round.genieId, game.frame(undefined, arena), delivery)
    for (const p of s.seats) round.send(p.id, game.frame(p, arena), p.out > lastSent ? 'reliable' : delivery)
  }
  function advance() {
    const playing = !s.winner
    step()
    for (const cue of s.cues) audio?.play(cue)
    s.cues.clear()
    if (playing && s.winner) broadcast()
  }
  const reconnect = reconnectSeat(s.seats, game.reset, (p) => {
    scene = undefined
    round.send(p.id, game.frame(p), 'reliable')
  })
  broadcast()
  return runRound({
    frame() {
      advance()
      if (s.winner && s.ending >= endingTicks) return s.winner
      const delivery = !s.winner && periodicDelivery(s.tick, lastSent, hz, 3)
      if (delivery) {
        broadcast(delivery)
        lastSent = s.tick
      }
      // Keep the same snapshot while the countdown holds. The view still checks
      // for a resize or a newly loaded 3D scene.
      if (scene?.tick !== s.tick || scene.ending !== s.ending) scene = game.frame()
      view.draw(scene)
    },
    finish: (winner) => round.finish({ winner }),
    input(id, data) {
      if (id === round.genieId) return
      advance()
      game.input(id, data)
      scene = undefined
    },
    reconnect(id) {
      if (id === round.genieId) return round.send(id, game.frame(undefined, game.snapshot()), 'reliable')
      reconnect(id)
    },
    paused(value) {
      for (const p of s.seats) game.reset(p)
      scene = undefined
      broadcast()
      audio?.pause(value)
    },
    stop() {
      view.stop()
      audio?.stop()
      canvas.remove()
    },
  })
}
