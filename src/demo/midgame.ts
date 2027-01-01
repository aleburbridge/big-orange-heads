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
  state.players[1].wishIds = ['jump', 'speed', 'resist']
  state.players[2].wishIds = ['peel', 'banana', 'speed']
  state.players[3].wishIds = ['shock', 'nitro', 'peel']
  return state
}
