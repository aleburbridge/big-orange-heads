import { games } from '../catalog'
import { createGame, type GameState } from '../gameState'
import type { Options } from '../types'
export const players = ['Grant', 'Peaches', 'Olive', 'Pip'].map((name, i) => ({ name, id: 'demo-' + i }))
export function scenario(options: Options, game: string, roster = players): GameState {
  const state = createGame(roster, options, { games, random: () => 0 })
  state.options.minigames.asyncChess.durationSeconds = Math.min(
    25,
    state.options.minigames.asyncChess.durationSeconds,
  )
  if (game === 'reign') return state
  if (state.phase !== 'game') throw Error('Expected a fresh game')
  const { offers, phase, ...base } = state
  if (game === 'templeRun' || game === 'bumperBalls')
    return { ...base, phase: 'showdownReady', game, number: 3, hearts: 0, until: 0, winner: 'humans' }
  return { ...base, phase: 'ready', game, twist: games[game].twists[0].id, until: 0 }
}
export const showdownScenario = (options: Options) => scenario(options, 'bumperBalls')
