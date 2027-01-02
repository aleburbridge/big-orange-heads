import type { Mask } from './genie/selection'
import type settings from '../spec/big-orange-heads-options.json'
export type Options = typeof settings
export type Random = () => number
export type PlayerId = string
export type Side = 'genie' | 'humans'
export type PlayerState = {
  face?: import('./human').Face
  readonly id: PlayerId
  name: string
  readonly mask?: Mask
  iq: number
  genieousness: number
  hasOrangeHead: boolean
  wishIds: string[]
  nakama?: PlayerId
}
export type Delivery = 'reliable' | 'fast'
export type RoundPlayer = Readonly<Omit<PlayerState, 'wishIds'>> & { readonly wishIds: readonly string[] }
export type PickOption = { id: string; name: string; text: string }
export type Rarity = 'common' | 'rare' | 'legendary'
export type Wish = PickOption & {
  tags: readonly string[]
  extraIqLoss?: number
  unique?: boolean
  rarity: Rarity
  requires?: { minHumans?: number; wishes?: readonly string[]; anyWish?: readonly string[] }
}
export type Round = {
  screen: HTMLElement
  /** Skip audio setup for a silent playback surface. */
  silent?: boolean
  roundNumber: number
  players: readonly RoundPlayer[]
  genieId: PlayerId
  twist: string
  send: (to: PlayerId, message: unknown, delivery?: Delivery) => void
  adjustIq: (id: string, delta: number, reason?: string) => void
  finish: (winner: Side) => void
  options: Options
  random: Random
  result?: (summary: string) => void
  /** Milliseconds into the optional pre-countdown scene, undefined outside it. */
  introElapsed?: () => number | undefined
  now: () => number
}
export type Phone = {
  root: HTMLElement
  playerId: PlayerId
  send: (message: unknown, delivery?: Delivery) => void
  options: Options
  now: () => number
}
// Shared by regular rounds and showdowns. Each keeps its own result contract.
export type GameInfo = {
  title: string
  music: import('./roundTrack').RoundTrack
  introMs?: number
  countdown?: 'skip' | 'in-game' | 'phone-header'
  ready: {
    sticker: 'still' | 'gesture' | 'silks' | 'snow' | 'ball'
    landscape?: 'all' | 'humans'
    genie?: string
    humans?: string
    spectator?: boolean
    hidePreviewSticker?: boolean
    butterflies?: boolean
    prepare?: () => () => void
  }
}

export type Game = GameInfo & {
  twists: readonly PickOption[]
  wishes: (
    side: Side,
    twist?: string,
    context?: { owned: readonly string[]; offering: boolean },
  ) => readonly Wish[]
  instructions: string
  gainOrder?: readonly string[]
  wishMarks?: Readonly<Record<string, 'peel' | 'point'>>
  readyCue?: (options: Options, seats: number) => string | undefined
  validate: (o: Options) => void
  start(round: Round): {
    input?: (from: PlayerId, message: unknown) => void
    reconnect?: (playerId: PlayerId) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
  controller(phone: Phone): {
    ready?: Promise<void>
    receive?: (message: unknown) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
}
