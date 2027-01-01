import { games } from '../catalog'
import { createGame, validSize, type GameState } from '../gameState'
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

// Exercise each hive layout with ordinary seats and the production twist list.
export function geenScenario(options: Options, params: URLSearchParams) {
  const count = Number(params.get('seats'))
  const roster =
    Number.isInteger(count) && validSize(count)
      ? [
          ...players,
          ...['Lemon', 'Kit', 'Scout', 'Fig'].map((name, i) => ({
            name,
            id: 'demo-' + (players.length + i),
          })),
        ].slice(0, count)
      : players
  const state = scenario(options, 'geen', roster)
  const twist = games.geen.twists.find((t) => t.id === params.get('twist'))
  if (twist) state.twist = twist.id
  return state
}
