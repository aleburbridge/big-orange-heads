import type { Round } from '../types'
import { contacts } from './raceHurdles'
import { strideProgress } from './raceTrack'

// Original silk rows 1, 3 and 4. Ganondorf’s Horse wears the black number disc.
export const horses = ['Sakura Dash', 'Ganondorf’s Horse', 'Symboli Runner', 'Gold Star']
export const genieHorse = 2
export const humanHorses = [1, 3, 4]

export type Runner = {
  number: number
  name: string
  genie: boolean
  backers: number
  lead: number
  distance: number
  steps: number
  gallop: boolean
  strideMs: number
  strideEnd: number // Horse clock at the end of this stride
  next: number // Corresponding time on the shared race clock
  jumps: boolean[]
  slowdowns: { start: number; end: number }[]
  crossed?: number
}

export function standings(a: Runner, b: Runner) {
  return b.distance - a.distance || (a.crossed ?? 0) - (b.crossed ?? 0)
}

// Convert a stride deadline on the horse's clock to elapsed race time.
// Each second at half speed costs 500 ms, even across a change of pace.
function raceTime(h: Runner, time: number) {
  for (const { start, end } of h.slowdowns) {
    time += Math.max(0, Math.min((end - start) / 2, time - start))
  }
  return time
}

export function slowdownAt(h: Runner, elapsed: number) {
  return h.slowdowns.find(({ start, end }) => start <= elapsed && elapsed < end)
}

function scheduleStride(h: Runner, total: number) {
  const from = h.strideEnd
  h.strideEnd += h.strideMs
  if (!h.genie) {
    const before = strideProgress(h, from, total)
    const after = strideProgress(h, h.strideEnd, total)
    for (const [i, contact] of contacts.entries()) {
      if (h.jumps[i] || contact <= before || contact > after) continue
      // A rail can fall between strides, including a double Gallop step.
      const start = raceTime(h, from + ((contact - before) / (after - before)) * h.strideMs)
      const end = start + 1000
      const previous = h.slowdowns.at(-1)
      if (previous && previous.end > start) previous.end = end
      else h.slowdowns.push({ start, end })
    }
  }
  h.next = raceTime(h, h.strideEnd)
}

export function heat(r: Round, picks: Map<string, number>) {
  const c = r.options.minigames.horseRace
  const total = c.trackUnits
  const pace = () => c.strideMs * (0.6 + 0.8 * r.random())
  const field: Runner[] = horses.map((name, i) => {
    const number = i + 1
    const genie = number === genieHorse
    const backers = r.players.filter((p) => picks.get(p.id) === number).length
    const side = genie ? 'genie' : 'humans'
    const perk = backers && r.modifier?.side === side ? r.modifier.id : undefined
    const percent =
      (genie ? c.genieLeadPercentPerHuman * (r.players.length - 1) : 0) + (perk === 'flying-start' ? 12.5 : 0)
    const lead = Math.round(total * Math.min(0.4, percent / 100))
    const strideMs = pace()
    return {
      number,
      name,
      genie,
      backers,
      lead,
      distance: lead,
      steps: 0,
      gallop: perk === 'gallop',
      strideMs,
      strideEnd: 0,
      next: 0,
      jumps: [],
      slowdowns: [],
    }
  })
  // Draw once per horse and rail, independent of backers, frames and reconnects.
  for (const h of field) {
    if (!h.genie) h.jumps = contacts.map(() => r.random() < 0.5)
    scheduleStride(h, total)
  }
  const times: number[] = []
  let winner: Runner | undefined
  // Merge the four stride clocks in time order. A late frame must consume
  // the same pace draws and stop at the very same crossing as a fast frame.
  function advance(elapsed: number) {
    while (!winner) {
      const at = Math.min(...field.map((h) => h.next))
      if (at > elapsed) break
      const finishers: Runner[] = []
      for (const h of field) {
        if (h.next !== at) continue
        h.steps++
        h.distance = Math.min(total, h.distance + (h.gallop && h.steps % 6 === 0 ? 2 : 1))
        if (h.backers) {
          if (h.distance >= total / 2) times[2] ??= at
          if (h.distance >= total * 0.75) times[1] ??= at
        }
        if (h.distance === total) {
          h.crossed = at
          h.next = Infinity
          if (h.backers) finishers.push(h)
        } else {
          if (h.steps % 8 === 0) h.strideMs = pace()
          scheduleStride(h, total)
        }
      }
      if (finishers.length) {
        winner = finishers.length === 1 ? finishers[0] : finishers[Math.floor(r.random() * finishers.length)]
        times[0] = at
      }
    }
    return winner
  }
  return { field, times, advance }
}
