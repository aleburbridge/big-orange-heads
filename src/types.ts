import type { Mask } from './genie/selection'
import type settings from '../spec/big-orange-heads-options.json'
export type Options = typeof settings
export type Random = () => number
export type PlayerId = string
export type Side = 'genie' | 'humans'
export type Stat = keyof Options['startingStats']
type PlayerData = {
  readonly id: PlayerId
  name: string
  readonly mask?: Mask
  stats: Record<Stat, number>
  hasOrangeHead: boolean
  wishIds: string[]
  relicIds: string[]
}
// Live records enforce stat invariants. Wire data and checkpoints are plain values.
export type PlayerState = PlayerData & { readonly checkpoint?: never }
export type Player = PlayerData & { checkpoint(): PlayerState }
export type Emit = (name: string, data?: unknown) => void
export type On = <T = unknown>(name: string, listener: (data: T) => void) => () => void
export type Delivery = 'reliable' | 'fast'
export type RoundPlayer = Readonly<Pick<PlayerState, 'id' | 'name' | 'mask' | 'hasOrangeHead'>> & {
  readonly stats: Readonly<PlayerState['stats']>
}
export type RoundEffect = (adjust: (id: PlayerId, stat: Stat, delta: number) => void) => void
export type Round = {
  screen: HTMLElement
  roundNumber: number
  players: readonly RoundPlayer[]
  genieId: PlayerId
  modifier?: { id: string; side: Side }
  send: (to: PlayerId, message: unknown, delivery?: Delivery) => void
  // Local facts reach match listeners under minigame.<name>.
  emit: Emit
  finish: (winner: Side, onAccepted?: RoundEffect) => void
  options: Options
  random: Random
  result?: (summary: string) => void
  now: () => number
}
export type Phone = {
  root: HTMLElement
  playerId: PlayerId
  send: (message: unknown, delivery?: Delivery) => void
  options: Options
  now: () => number
}
export type Game = {
  bestOf?: 1 | 3 | 5
  title: string
  instructions: string
  wheelLabel?: string
  readyCue?: (options: Options) => string | undefined
  validate: (o: Options) => void
  modifierOptions?: (side: Side) => readonly { id: string; label: string }[]
  start(round: Round): {
    input?: (from: PlayerId, message: unknown) => void
    reconnect?: (playerId: PlayerId) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
  controller(phone: Phone): {
    ready?: Promise<void>
    // Runs synchronously in the user gesture before the Ready packet leaves.
    onReadyPress?: () => void
    receive?: (message: unknown) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
}
