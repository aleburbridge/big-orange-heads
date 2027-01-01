import type { IqLosses } from './progression'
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
  stage: 'opening' | 'reason' | 'hit' | 'total'
  label: string
  progress: number
  maximum: number
  humans: Result[]
}

const entrance = 900
const credit = 800
const suspense = 600
const beat = 1500
const readTotals = 2300
export const iqRecapMs = (losses: number, gains = false) =>
  entrance + (gains && losses ? credit : 0) + losses * beat + readTotals

export function shownIq(player: Result, progress: number) {
  return player.current - Math.round(player.delta * (1 - progress))
}

// Build the replay from actual costs and already settled scores. The clock only
// selects a frame, so pausing or skipping frames can never apply a reward twice.
export function iqResults(
  opening: readonly RoundPlayer[],
  settled: readonly RoundPlayer[],
  genie: string,
  start: number,
  losses: IqLosses,
) {
  let maximum = start
  const humans: Result[] = []
  for (const [i, { id, name, face, iq: before }] of opening.entries()) {
    if (id === genie) continue
    const after = settled[i].iq
    let earned = after - before
    for (const costs of losses.values()) earned += costs.get(id)?.points ?? 0
    maximum = Math.max(maximum, before + earned)
    humans.push({ id, name, face, before, after, earned, current: before, delta: 0, count: 0 })
  }
  const frames: IqRecap[] = []
  function frame(at: number, stage: IqRecap['stage'], label: string, roll = false) {
    const snapshot = humans.map((p) => ({ ...p }))
    // Eight 50 ms clock ticks for the digits and the lights beneath them.
    const ticks = roll ? 8 : 0
    for (let i = 0; i <= ticks; i++)
      frames.push({
        at: at + i * 50,
        stage,
        label,
        maximum,
        humans: snapshot,
        progress: roll ? i / ticks : 1,
      })
  }
  const gains = humans.some((p) => p.earned > 0)
  let at = 0
  if (losses.size || gains) {
    frame(at, 'opening', '')
    at += entrance
  }
  if (gains) {
    for (const p of humans) {
      p.delta = p.earned
      p.current += p.earned
    }
    if (losses.size) {
      frame(at, 'opening', '', true)
      for (const p of humans) p.delta = 0
      at += credit
    }
  }
  for (const [reason, costs] of losses) {
    frame(at, 'reason', reason)
    for (const p of humans) {
      const cost = costs.get(p.id)
      if (!cost) continue
      p.count = cost.count
      p.delta = -cost.points
      p.current -= cost.points
    }
    frame(at + suspense, 'hit', reason, true)
    for (const p of humans) p.count = p.delta = 0
    at += beat
  }
  for (const p of humans) p.delta = p.after - p.before
  frame(at, 'total', 'Final IQ', gains && !losses.size)
  return { frames, duration: iqRecapMs(losses.size, gains), index: -1 }
}
