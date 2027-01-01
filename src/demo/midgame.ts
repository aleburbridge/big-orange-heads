import { setReward } from '../progressionRules'
import type { Options } from '../types'
import { readyScenario } from './scenario'

// Three human sweeps against Pip.
export function midgame(options: Options) {
  const stats = { iq: 72 }
  const human = {
    stats,
    wishes: [
      'severancePay',
      'theComebackKid',
      'middleManagement',
      'leftmostWish',
      'thoughtsAndPrayers',
      'freshlySqueezed',
    ],
  } as const
  return readyScenario(options, {
    game: 'horseRace',
    round: 7,
    set: 4,
    genieousness: 3 * setReward.genieousness,
    genie: 'Pip',
    players: {
      Grant: human,
      Peaches: human,
      Olive: human,
      Pip: { stats },
    },
  })
}
