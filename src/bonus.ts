import type { Options, Player, Random, Emit } from './types'

export type Relic = { id: string; name: string; text: string }
export type BonusContext = {
  options: Options
  players: Player[]
  genie: () => string
  random: Random
  emit: Emit
  now: () => number
}
// Only the addressed phone receives this opaque payload. Bonus components
// own its shape, deadlines and attempt identities.
export interface Bonuses {
  relics: Relic[]
  acquire(player: Player, id: string): void
  enterShowdown(): void
  leaveShowdown(): void
  tick(inPlay: boolean): boolean
  input(player: Player, message: unknown): boolean
  popupOwner(): string | undefined
  view(player: Player): unknown
  roundEnded(losers: string[]): void
  nextGenie(id: string): void
  dispose(): void
}
export type BonusProps = {
  value: unknown
  paused: boolean
  now: () => number
  send: (message: unknown) => void
  options: Options
}
