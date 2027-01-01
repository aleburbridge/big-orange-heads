import type { Game, Round } from '../../types'
import { element } from '../shared'
import { soundBank } from './audio'
import { frame } from './frame'
import { display } from './render'
import { createMatch, hz } from './simulation'
import type { Character } from './types'

export const start: Game['start'] = (round: Round) => {
  const audio = round.silent ? undefined : soundBank()
  const game = createMatch(round, audio?.cue)
  const { state } = game
  const canvas = element(round.screen, 'canvas', 'geen-field')
  const view = display(canvas, round.twist)
  let raf = 0,
    lastFrame = 0,
    paused = false,
    done = false
  const epochs = new Map<string, number>()
  function send(p: Character, reliable = true) {
    epochs.set(p.id, p.epoch)
    round.send(p.id, frame(state, p, round.twist), reliable ? 'reliable' : 'fast')
  }
  function reset(p: Character) {
    game.reset(p)
    send(p)
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    while (state.tick < until && !state.winner) game.step()
  }
  function loop() {
    if (paused || done) return
    advance()
    view.draw(state)
    const periodic = state.tick - lastFrame >= hz / 20
    const reliable = Math.floor(state.tick / hz) !== Math.floor(lastFrame / hz)
    for (const p of state.players) {
      const sync = !!state.winner || epochs.get(p.id) !== p.epoch
      if (periodic || sync) send(p, sync || reliable)
    }
    if (periodic) lastFrame = state.tick
    if (state.winner) {
      done = true
      const tally = state.score + '/' + state.goal + ' berries'
      round.result?.(state.winner === 'genie' ? 'All Workers down · ' + tally : 'Hive full · ' + tally)
      round.finish(state.winner)
      return
    }
    raf = requestAnimationFrame(loop)
  }
  for (const p of state.players) send(p)
  view.draw(state)
  raf = requestAnimationFrame(loop)
  return {
    input(id, data) {
      if (done || paused) return
      advance()
      if (!state.winner) game.input(id, data)
    },
    reconnect(id) {
      const p = state.players.find((seat) => seat.id === id)
      if (p && !done) reset(p)
    },
    paused(value) {
      if (done || paused === value) return
      paused = value
      audio?.pause(value)
      cancelAnimationFrame(raf)
      for (const p of state.players) reset(p)
      if (!paused) raf = requestAnimationFrame(loop)
    },
    stop() {
      done = true
      cancelAnimationFrame(raf)
      audio?.stop()
      view.stop()
      canvas.remove()
    },
  }
}
