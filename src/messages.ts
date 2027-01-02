import type { Mask } from './genie/selection'
import type { Options, PlayerState, Side } from './types'
import type { PickOption, Wish } from './types'
import type { Prompt } from './prompts'

export type Phase =
  | 'game'
  | 'twist'
  | 'ready'
  | 'showdownReady'
  | 'showdown'
  | 'playing'
  | 'wish'
  | 'reveal'
  | 'handoff'
  | 'victory'
export const isShowdown = (phase?: Phase) => phase === 'showdownReady' || phase === 'showdown'
export const isLive = (phase?: Phase) => phase === 'playing' || phase === 'showdown'
export const isReady = (phase?: Phase) => phase === 'ready' || phase === 'showdownReady'
export type RoundCue =
  | { kind: 'enter' }
  | { kind: 'intro'; durationMs: number }
  | { kind: 'countdown'; count: number }
  | { kind: 'result' | 'return'; winner: string; side?: Side }
  | { kind: 'announce' | 'return'; side: 'humans'; showdown: true }
export const genieHearts = 2
export const countdownSeconds = 5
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
  twist?: PickOption
  genie: string
  genieName: string
  genieTotal: number
  incomingFace?: import('./human').Face
  genieMask?: Mask
  hearts: number
  winner?: Side
  iqChange?: number
  player: PlayerState
  wishes: Pick<Wish, 'id' | 'name' | 'text' | 'rarity'>[]
  prompt?: Prompt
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

// Check ordering without consuming the sequence. Games commit it only after
// validating the payload, and keep separate counters for independent actions.
function newerSequence(seq: unknown, previous: number): seq is number {
  return typeof seq === 'number' && Number.isSafeInteger(seq) && seq > previous
}

export function freshInput(
  data: unknown,
  epoch: number,
  previous: number,
): data is Record<string, unknown> & { epoch: number; seq: number } {
  return record(data) && data.epoch === epoch && newerSequence(data.seq, previous)
}

export function axis(value: unknown): value is number {
  return typeof value === 'number' && Math.abs(value) <= 1
}

export function freshTilt(
  data: Record<string, unknown>,
  previous: number,
): data is { tilt: number; seq: number } {
  return newerSequence(data.seq, previous) && typeof data.tilt === 'number' && Math.abs(data.tilt) <= 180
}
