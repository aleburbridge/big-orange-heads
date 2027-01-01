import type { Round } from '../types'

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
  next: number
  crossed?: number
}

export function standings(a: Runner, b: Runner) {
  return b.distance - a.distance || (a.crossed ?? 0) - (b.crossed ?? 0)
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
      next: strideMs,
    }
  })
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
          h.next = at + h.strideMs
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
