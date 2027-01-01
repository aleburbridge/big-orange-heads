import type { Mask } from './genie/selection'
import type { Options, PlayerState, Side } from './types'
import type { WishView } from './wishes'
import type { Prompt } from './prompts'

export type Phase =
  | 'spin'
  | 'ready'
  | 'showdownReady'
  | 'showdown'
  | 'playing'
  | 'wish'
  | 'partner'
  | 'reveal'
  | 'vote'
  | 'handoff'
  | 'victory'
export const isShowdown = (phase?: Phase) => phase === 'showdownReady' || phase === 'showdown'
export const isLive = (phase?: Phase) => phase === 'playing' || phase === 'showdown'
export const isReady = (phase?: Phase) => phase === 'ready' || phase === 'showdownReady'
export type RoundCue =
  | { kind: 'enter' }
  | { kind: 'countdown'; count: number }
  | { kind: 'result' | 'return'; winner: string; side?: Side }
export const flightMs = 1800
export type Snapshot = {
  ball?: number
  cue?: RoundCue
  type: 'state'
  session: string
  phase: Phase
  roundId: string
  number: number
  game: string
  modifier?: { id: string; side: Side; label: string }
  genie: string
  genieName: string
  genieMask?: Mask
  humanity: number
  genieousness: number
  winner?: Side
  iqChange?: number
  player: PlayerState
  wishes: WishView[]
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
  | { type: 'lobby'; count: number; index: number; mask?: Mask; taken?: Mask[]; canStart?: boolean }
export function record(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
