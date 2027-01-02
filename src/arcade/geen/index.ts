import { roundTrack } from '../../roundTrack'
import type { Game } from '../../types'
import { requireValue } from '../shared'
import { berriesDeposited } from './berries'
import { arenaFor } from './maps'
import { controller } from './phone'
import { start } from './start'
import { respawnSeconds, twists, wishes } from './wishes'
import './style.css'

export const geen: Game = {
  title: 'Killer Geen Black',
  music: roundTrack('killer-queen-black'),
  gainOrder: [berriesDeposited],
  instructions:
    'Workers fill the hive with berries. The Queen dashes through Workers to knock them all out at once.',
  ready: {
    sticker: 'gesture',
    genie:
      'Drag on the left to fly. Tap the right half to dash forward on the ground or aim in the air. In Grounded, tap to jump and use Dash in the corner.',
    humans:
      'Drag left or right to run. Hold the right half to jump higher. With wings, drag up to fly and tap right to throw.',
  },
  readyCue: (options, seats) =>
    options.minigames.geen.berryGoals[seats - 3] +
    ' berries · Workers respawn in ' +
    respawnSeconds(seats) +
    's',
  twists,
  wishes,
  validate(options) {
    const goals = options.minigames.geen?.berryGoals
    requireValue(
      'geen.berryGoals',
      Array.isArray(goals) &&
        goals.length === 6 &&
        Array.from(goals).every(
          (goal, i) =>
            Number.isSafeInteger(goal) &&
            goal > (goals[i - 1] ?? 0) &&
            goal <= arenaFor(i + 3).berries.length,
        ),
    )
  },
  start,
  controller,
}
