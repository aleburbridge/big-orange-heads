import type { Game } from '../../types'
import { requireValue } from '../shared'
import { arenaFor } from './maps'
import { controller } from './phone'
import { start } from './start'
import { respawnSeconds, twists, wishes } from './wishes'
import './style.css'

export const geen: Game = {
  title: 'Killer Geen Black',
  instructions:
    'Workers fill the hive with berries. The Queen dashes through Workers to knock them all out at once.',
  phoneReady: {
    genie: 'Aim with the stick. Dash through Workers to knock them out. Land to recharge in flying twists.',
    humans: 'Run over berries to pick them up. Hold Jump for height. Carry or throw berries into the hive.',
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
