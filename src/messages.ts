import type { Options, PlayerState, Side } from './types'
import type { WishView } from './wishes'
import type { Relic } from './bonus'
import type { Prompt } from './prompts'

export type Phase =
  'spin' | 'ready' | 'playing' | 'wish' | 'partner' | 'reveal' | 'vote' | 'relic' | 'handoff' | 'victory'
export type Snapshot = {
  type: 'state'
  session: string
  phase: Phase
  roundId: string
  number: number
  game: string
  modifier?: { id: string; side: Side; label: string }
  genie: string
  genieName: string
  winner?: Side
  iqChange?: number
  player: PlayerState
  wishes: WishView[]
  copyOffer?: { id: string; price: number; remaining: number }
  relics: Relic[]
  prompt?: Prompt
  bonus?: unknown
  now: number
  until: number
  roundStart: number
  paused: boolean
  ready: boolean
}
export type HostPacket =
  | Snapshot
  | { type: 'init'; session: string; options: Options }
  | { type: 'control'; roundId: string; data: unknown }
  | { type: 'lobby'; count: number; index: number }
export function record(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
