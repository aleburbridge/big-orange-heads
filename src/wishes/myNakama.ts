import type { Options } from '../types'
import { count } from '../checkpoint'
import { adjustStat } from '../players'
import { stateful, type Behavior } from './behavior'

export function myNakama({ strength, strengthPerIqLoss }: Options['wishes']['myNakama']): Behavior {
  return {
    requiresPartner: true,
    ...stateful(
      () => ({ remainder: 0 }),
      (s) => count(s.remainder) && s.remainder < strengthPerIqLoss,
      (owner, on, emit, _copies, state, partner) => {
        on<{ playerId: string }>('strength.gained', (event) => {
          if (event.playerId !== partner()) return
          const earned = adjustStat(owner, emit, 'strength', strength)
          const total = state.remainder + earned
          const penalty = Math.floor(total / strengthPerIqLoss)
          state.remainder = total % strengthPerIqLoss
          if (penalty) adjustStat(owner, emit, 'iq', -penalty)
        })
      },
    ),
  }
}
