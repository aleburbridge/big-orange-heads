import type { Options } from '../types'
import { readyScenario } from './scenario'

// Two human sweeps, first against Peaches and then against Olive.
export function midgame(options: Options) {
  const first = ['employeeOfTheMonth', 'theComebackKid', 'middleManagement'] as const
  const second = ['leftmostWish', 'suddenWealth', 'freshlySqueezed'] as const
  const both = { wishes: [...first, ...second], relics: ['battleCry', 'rockTheBaby'] } as const
  const iq = 72
  const gold = options.startingStats.gold + options.balance.wishCopyPriceGold
  return readyScenario(options, {
    game: 'horseRace',
    round: 7,
    set: 3,
    genie: 'Pip',
    previousGenie: 'Olive',
    previousWinner: 'humans',
    modifier: { id: 'gallop', side: 'genie' },
    players: {
      Grant: { ...both, stats: { iq, gold } },
      Peaches: { wishes: first, relics: ['battleCry'], stats: { iq } },
      Olive: { wishes: second, relics: ['rockTheBaby'], stats: { iq } },
      Pip: { ...both, stats: { iq, genieousness: options.startingStats.genieousness + 1 } },
    },
  })
}
