import type { Delivery, Game, Round } from '../../types'
import { fixedSteps, periodicDelivery, reconnectSeat, runRound } from '../../roundLoop'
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
  const advance = fixedSteps(round, hz, state, game.step)
  let lastFrame = 0,
    lastDraw = state.tick
  const epochs = new Map<string, number>()
  function send(p: Character, data: Frame, delivery: Delivery = 'reliable') {
    epochs.set(p.id, p.epoch)
    round.send(p.id, data, delivery)
  }
  function broadcast(delivery?: Delivery) {
    let forSeat: ReturnType<typeof phoneFrames> | undefined
    for (const p of state.players) {
      const sync = !!state.winner || epochs.get(p.id) !== p.epoch
      if (!delivery && !sync) continue
      forSeat ??= phoneFrames(state, round.twist)
      send(p, forSeat(p), sync ? 'reliable' : delivery)
    }
  }
  broadcast('reliable')
  view.draw(state)
  return runRound({
    frame() {
      advance()
      if (state.tick !== lastDraw) {
        view.draw(state)
        lastDraw = state.tick
      }
      const delivery = periodicDelivery(state.tick, lastFrame, hz, hz / 20)
      broadcast(delivery)
      if (delivery) lastFrame = state.tick
      return state.winner
    },
    finish(winner) {
      const tally = state.score + '/' + state.goal + ' berries'
      round.result?.(winner === 'genie' ? 'All Workers down · ' + tally : 'Hive full · ' + tally)
      round.finish(winner)
    },
    input(id, data) {
      advance()
      if (!state.winner) game.input(id, data)
    },
    reconnect: reconnectSeat(state.players, game.reset, (p) => send(p, frame(state, p, round.twist))),
    paused(value) {
      audio?.pause(value)
      for (const p of state.players) game.reset(p)
      broadcast('reliable')
    },
    stop() {
      audio?.stop()
      view.stop()
      canvas.remove()
    },
  })
}
