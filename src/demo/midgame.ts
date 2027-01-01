import { games } from '../catalog'
import type { GameState } from '../gameState'
import { eligibleWishes, offer } from '../wishes'
import { wingdingsChance } from '../wishes/options'
import type { Options } from '../types'
import { scenario } from './scenario'

export function midgame(options: Options) {
  const state = scenario(options, 'horseRace')
  state.genie = state.players[3].id
  state.number = 4
  state.hearts = 2
  state.players[0].iq = 0
  state.players[0].hasOrangeHead = true
  state.players[1].iq = 60
  state.players[2].iq = 65
  state.players[0].wishIds = ['peel', 'peel', 'nitro', 'nitro']
  state.players[1].wishIds = ['jump', 'speed', 'nitro']
  state.players[2].wishIds = ['peel', 'banana', 'speed']
  state.players[3].wishIds = ['shock', 'nitro', 'peel']
  return state
}

export function headWish(options: Options): GameState {
  const state = midgame(options)
  state.players[0].hasOrangeHead = false
  return {
    ...state,
    phase: 'wish',
    winner: 'genie',
    summary: '',
    until: options.choices.timeoutSeconds * 1000,
    iqChanges: state.players.map((p) => [p.id, p.id === state.genie ? 0 : -options.iq.loss]),
    offers: state.players.map((p) =>
      offer(
        p,
        eligibleWishes(games[state.game], p, state.genie, state.players.length - 1, state.twist),
        p.id === state.genie ? 3 : 5,
        Math.random,
        wingdingsChance(options.iq, p.iq),
        p === state.players[0],
      ),
    ),
  }
}
