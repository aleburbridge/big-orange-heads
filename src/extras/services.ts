import type { BonusContext } from '../bonus'
import type { Player } from '../types'

// Shared by the bonus systems. One sequence identifies all private attempts.
export type Services = BonusContext & {
  player: (id: string) => Player
  nextId: () => number
  notify: (owner: Player, text: string) => void
}
export type CheckAttempt = (id: number, until: number) => void
export type Saved<T> = Omit<T, 'owner'> & { owner: string }
