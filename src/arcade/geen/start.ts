import type { Game, Round } from '../../types'
import { element } from '../shared'
import { soundBank } from './audio'
import { frame, phoneFrames } from './frame'
import { display } from './render'
import { createMatch, hz } from './simulation'
import type { Character, Frame } from './types'

export const start: Game['start'] = (round: Round) => {
  const audio = round.silent ? undefined : soundBank()
  const game = createMatch(round, audio?.cue)
  const { state } = game
  const canvas = element(round.screen, 'canvas', 'geen-field')
  const view = display(canvas, round.twist)
  let raf = 0,
    lastFrame = 0,
    lastDraw = state.tick,
    paused = false,
    done = false
  const epochs = new Map<string, number>()
  function send(p: Character, data: Frame, reliable = true) {
    epochs.set(p.id, p.epoch)
    round.send(p.id, data, reliable ? 'reliable' : 'fast')
  }
  function broadcast(all: boolean, reliable = true) {
    let forSeat: ReturnType<typeof phoneFrames> | undefined
    for (const p of state.players) {
      const sync = !!state.winner || epochs.get(p.id) !== p.epoch
      if (!all && !sync) continue
      forSeat ??= phoneFrames(state, round.twist)
      send(p, forSeat(p), sync || reliable)
    }
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    while (state.tick < until && !state.winner) game.step()
  }
  function loop() {
    if (paused || done) return
    advance()
    if (state.tick !== lastDraw) {
      view.draw(state)
      lastDraw = state.tick
    }
    const periodic = state.tick - lastFrame >= hz / 20
    const reliable = Math.floor(state.tick / hz) !== Math.floor(lastFrame / hz)
    broadcast(periodic, reliable)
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
  broadcast(true)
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
      if (p && !done) {
        game.reset(p)
        send(p, frame(state, p, round.twist))
      }
    },
    paused(value) {
      if (done || paused === value) return
      paused = value
      audio?.pause(value)
      cancelAnimationFrame(raf)
      for (const p of state.players) game.reset(p)
      broadcast(true)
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
