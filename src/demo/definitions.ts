import type { MinigameId } from '../catalog'
import type { Options, Random } from '../types'
import {
  bumperBot,
  chessBot,
  heartBot,
  hiveBot,
  raceBot,
  snowballBot,
  templeBot,
  type BotMove,
} from './moves'
import {
  geenScenario,
  headWish,
  midgame,
  omegaArsenal,
  omegaRunners,
  omegaWishes,
  standard,
  type Preset,
} from './presets'

type Example = {
  seats: number
  // Elapsed play time to skip after the opening bot input, in milliseconds.
  offset?: number
  // Genie first, then humans. Seats without a list play with no wishes.
  wishes?: string[][]
}

type DemoDefinition = {
  presets: Record<string, Preset>
  // Make a fresh controller for every seat and round.
  bot: (random: Random) => BotMove
  soloDelay?: (random: Random) => number
  tuneSolo?: (options: Options) => void
  examples: [Example, Example, Example]
  previewDelay?: (index: number) => number
  tunePreview?: (options: Options) => void
  hidePreviewLabel?: boolean
}

export const demos: Record<MinigameId, DemoDefinition> = {
  bumperBalls: {
    presets: { showdown: standard },
    bot: bumperBot,
    examples: [{ seats: 4 }, { seats: 5, offset: 6500 }, { seats: 7, offset: 17000 }],
  },
  penguins: {
    presets: { penguins: standard },
    bot: () => snowballBot,
    examples: [{ seats: 4 }, { seats: 5 }, { seats: 6 }],
  },
  templeRun: {
    presets: { temple: standard },
    bot: () => templeBot,
    examples: [
      { seats: 4, offset: 2400 },
      { seats: 3, offset: 7500 },
      { seats: 5, offset: 12000 },
    ],
  },
  asyncChess: {
    presets: { chess: standard },
    bot: () => chessBot,
    tuneSolo({ minigames }) {
      minigames.asyncChess.durationSeconds = Math.min(50, minigames.asyncChess.durationSeconds)
    },
    // Stagger chess moves so each one reads clearly.
    previewDelay: (index) => index * 450,
    examples: [
      { seats: 3 },
      { seats: 4, wishes: [['guard'], ['rook'], ['mitosis']] },
      // With two humans, Opening Book lets Black capture before the Genie moves again.
      { seats: 3, wishes: [['guard'], ['opening', 'queen'], ['mitosis']] },
    ],
  },
  heartAttack: {
    presets: {
      omega: standard,
      heart: standard,
      'omega-wishes': omegaWishes,
      'omega-arsenal': omegaArsenal,
      'omega-runners': omegaRunners,
    },
    bot: () => heartBot,
    examples: [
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
  },
  geen: {
    presets: { geen: geenScenario },
    bot: hiveBot,
    // Avoid giving the first seat a head start in a short dash fight.
    soloDelay: (random) => 200 + random() * 400,
    examples: [
      { seats: 5 },
      { seats: 7, wishes: [['mines'], ['flight'], ['sprint']] },
      { seats: 8, wishes: [['reach', 'mines'], ['flight'], ['sprint']] },
    ],
  },
  horseRace: {
    presets: { '': standard, midgame, head: headWish },
    bot: () => raceBot,
    // Pick horses before skipping ahead.
    previewDelay: () => 0,
    tunePreview({ minigames }) {
      minigames.horseRace.hurdles = false
    },
    hidePreviewLabel: true,
    examples: [{ seats: 4 }, { seats: 4, offset: 5000 }, { seats: 4, offset: 11000 }],
  },
}

export function demoFor(game: string) {
  if (!Object.hasOwn(demos, game)) throw Error('Unknown demo game ' + game)
  return demos[game as MinigameId]
}
