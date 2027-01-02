import { teamLoss, type IqChanges } from './progression'
import type { RoundPlayer } from './types'

type Result = Pick<RoundPlayer, 'id' | 'name' | 'face'> & {
  before: number
  after: number
  earned: number
  current: number
  delta: number
  count: number
}

export type IqRecap = {
  at: number
  stage: 'opening' | 'reason' | 'hit'
  label: string
  progress: number
  maximum: number
  humans: Result[]
}

export const slamMs = 500
export const hoverMs = 1500
const entrance = slamMs + hoverMs
const suspense = 600
export const rollMs = 800
const frameMs = 50
const betweenReasons = 500
const hold = 2000
const teamHold = 5000

export type GenieProgress = 'hover' | number
export const genieHoverMs = 1000
export const genieResultMs = genieHoverMs + rollMs + 1000

export function genieWinProgress(elapsed: number): GenieProgress {
  if (elapsed < genieHoverMs) return 'hover'
  const time = Math.floor((elapsed - genieHoverMs) / frameMs) * frameMs
  return Math.min(1, time / rollMs)
}

// The second recordings strike at about 0, 55, 142, 280 and 463 ms.
// Snap to the host's 50 ms frames. Repeat the single strike once per point.
const burst = [0, 50, 150, 300, 450]
const singles = [0, 150, 300, 450, 600]
export function iqHits(delta: number) {
  const points = Math.abs(delta)
  return points > singles.length
    ? { variant: 2, impacts: burst }
    : { variant: 1, impacts: singles.slice(0, points) }
}

export function shownIq({ current, delta }: Pick<Result, 'current' | 'delta'>, progress: number) {
  if (!delta || progress === 1) return current
  const { impacts } = iqHits(delta)
  const hits = impacts.filter((ms) => ms <= progress * rollMs).length
  return current - delta + Math.round((delta * hits) / impacts.length)
}

// Build the replay from actual changes and already settled scores. The clock only
// selects a frame, so pausing or skipping frames can never apply a reward twice.
export function iqResults(
  opening: readonly RoundPlayer[],
  settled: readonly RoundPlayer[],
  genie: string,
  start: number,
  { gains, losses }: IqChanges,
) {
  let maximum = start
  const humans: Result[] = []
  for (const [i, { id, name, face, iq: before }] of opening.entries()) {
    if (id === genie) continue
    const after = settled[i].iq
    let earned = 0
    for (const seats of gains.values()) earned += seats.get(id)?.points ?? 0
    maximum = Math.max(maximum, before + earned)
    humans.push({ id, name, face, before, after, earned, current: before, delta: 0, count: 0 })
  }
  const frames: IqRecap[] = []
  function frame(at: number, stage: IqRecap['stage'], label: string, rollMs = 0) {
    const snapshot = humans.map((p) => ({ ...p }))
    const ticks = rollMs / frameMs
    for (let i = 0; i <= ticks; i++)
      frames.push({
        at: at + i * frameMs,
        stage,
        label,
        maximum,
        humans: snapshot,
        progress: ticks ? i / ticks : 1,
      })
  }
  frame(0, 'opening', '')
  let at = entrance
  for (const [reason, seats] of [...gains, ...losses]) {
    if (!seats.size) continue
    frame(at, 'reason', reason)
    for (const p of humans) {
      const change = seats.get(p.id)
      if (!change) continue
      p.count = change.count
      p.delta = change.points
      p.current += change.points
    }
    frame(at + suspense, 'hit', reason, rollMs)
    for (const p of humans) p.count = p.delta = 0
    at += suspense + rollMs + betweenReasons
  }
  // Start the hold when the signed change gives way to the settled IQ.
  const last = frames[frames.length - 1]
  const duration = last.at ? last.at + (last.label === teamLoss ? teamHold : hold) : 4400
  return { frames, duration, index: -1 }
}
