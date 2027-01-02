import type { Showdown } from '../../showdown/types'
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
  let raf = 0,
    paused = false,
    stopped = false,
    lastSent = 0
  function broadcast(periodic = false) {
    const arena = game.snapshot()
    const fast = periodic && Math.floor(s.tick / hz) === Math.floor(lastSent / hz)
    if (round.genieId) round.send(round.genieId, game.frame(undefined, arena), fast ? 'fast' : 'reliable')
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
      round.finish({ winner: s.winner })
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
      if (paused || stopped || id === round.genieId) return
      advance()
      game.input(id, data)
      scene = undefined
    },
    reconnect(id: string) {
      if (stopped) return
      if (id === round.genieId) return round.send(id, game.frame(undefined, game.snapshot()), 'reliable')
      const p = s.seats.find((p) => p.id === id)
      if (p) {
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
