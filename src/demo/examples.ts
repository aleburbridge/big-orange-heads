import type { GameState } from '../gameState'
import type { Options } from '../types'
import { demoFor } from './definitions'
import { roster, readyState } from './scenario'

export const exampleCount = 3

export function exampleOffset(game: string, index: number) {
  return demoFor(game).examples[index].offset ?? 0
}

export function example(options: Options, game: string, twist: string | undefined, index: number): GameState {
  const demo = demoFor(game)
  const { seats, wishes } = demo.examples[index]
  const state = readyState(options, game, roster.slice(0, seats))
  demo.tunePreview?.(state.options)
  if (state.phase === 'ready') {
    if (twist) state.twist = twist
    state.number = index + 1
    wishes?.forEach((ids, i) => {
      state.players[i].wishIds = [...ids]
    })
  }
  return state
}
