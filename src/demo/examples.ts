import type { GameState } from '../gameState'
import type { Options } from '../types'
import { roster, scenario } from './scenario'

type Example = {
  seats: number
  // Elapsed play time to skip after the opening bot input, in milliseconds.
  offset?: number
  // Genie first, then humans. Seats without a list play with no wishes.
  wishes?: string[][]
}

const examples: Record<string, [Example, Example, Example]> = {
  asyncChess: [
    { seats: 3 },
    { seats: 4, wishes: [['guard'], ['rook'], ['mitosis']] },
    // With two humans, Opening Book lets Black capture before the Genie moves again.
    { seats: 3, wishes: [['guard'], ['opening', 'queen'], ['mitosis']] },
  ],
  heartAttack: [
    { seats: 4 },
    { seats: 4, offset: 8000, wishes: [['efficient'], ['saw'], ['helium']] },
    {
      seats: 4,
      offset: 3000,
      wishes: [
        ['goo', 'rhythm'],
        ['afterimage', 'pogo'],
        ['quake', 'helium'],
      ],
    },
  ],
  penguins: [
    { seats: 4 },
    { seats: 5, wishes: [['reach'], ['skate']] },
    { seats: 6, wishes: [['reload'], ['skate']] },
  ],
  geen: [
    { seats: 5 },
    { seats: 7, wishes: [['mines'], ['flight'], ['sprint']] },
    { seats: 8, wishes: [['reach', 'mines'], ['flight'], ['sprint']] },
  ],
  horseRace: [{ seats: 4 }, { seats: 4, offset: 5000 }, { seats: 4, offset: 11000 }],
  bumperBalls: [{ seats: 4 }, { seats: 5, offset: 6500 }, { seats: 7, offset: 17000 }],
  templeRun: [
    { seats: 4, offset: 2400 },
    { seats: 3, offset: 7500 },
    { seats: 5, offset: 12000 },
  ],
}

export const exampleCount = examples.asyncChess.length
export function exampleOffset(game: string, index: number) {
  return examples[game][index].offset ?? 0
}

export function example(options: Options, game: string, twist: string | undefined, index: number): GameState {
  const { seats, wishes } = examples[game][index]
  const state = scenario(options, game, roster.slice(0, seats))
  // Keep the supplied clock. Only the solo demo shortens Chess.
  state.options.minigames.asyncChess.durationSeconds = options.minigames.asyncChess.durationSeconds
  if (game === 'horseRace') state.options.minigames.horseRace.hurdles = false
  if (state.phase === 'ready') {
    if (twist) state.twist = twist
    state.number = index + 1
    wishes?.forEach((ids, i) => {
      state.players[i].wishIds = [...ids]
    })
  }
  return state
}
