import type settings from '../spec/big-orange-heads-options.json'
export type Options = typeof settings
export type Random = () => number
export type PlayerId = string
export type Side = 'genie' | 'humans'
export type Stat = keyof Options['startingStats']
export type Player = {
  readonly id: PlayerId
  name: string
  stats: Record<Stat, number>
  hasOrangeHead: boolean
  wishIds: string[]
  relicIds: string[]
}
export type Emit = (name: string, data?: unknown) => void
export type On = <T = unknown>(name: string, listener: (data: T) => void) => () => void
export type Delivery = 'reliable' | 'fast'
export type Round = {
  screen: HTMLElement
  roundNumber: number
  players: readonly Player[]
  genieId: PlayerId
  modifier?: { id: string; side: Side }
  send: (to: PlayerId, message: unknown, delivery?: Delivery) => void
  emit: Emit
  finish: (winner: Side, onAccepted?: () => void) => void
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
  title: string
  instructions: string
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
    receive?: (message: unknown) => void
    paused?: (value: boolean) => void
    stop?: () => void
  }
}
