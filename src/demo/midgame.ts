import type { Options } from '../types'
import { readyScenario } from './scenario'

// Three human sweeps against Pip.
export function midgame(options: Options) {
  const first = ['employeeOfTheMonth', 'theComebackKid', 'middleManagement'] as const
  const second = ['leftmostWish', 'thoughtsAndPrayers', 'freshlySqueezed'] as const
  const both = { wishes: [...first, ...second], relics: ['battleCry', 'rockTheBaby'] } as const
  const iq = 72
  return readyScenario(options, {
    game: 'horseRace',
    round: 7,
    set: 4,
    genieousness: 75,
    genie: 'Pip',
    players: {
      Grant: { ...both, stats: { iq } },
      Peaches: { ...both, stats: { iq } },
      Olive: { ...both, stats: { iq } },
      Pip: { stats: { iq } },
    },
  })
}
