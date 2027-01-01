import type { Round } from '../types'
import { copies } from '../wishes'
import { courseFor } from './raceHurdles'
import { progressAt, runningTime, stepDistance, strideProgress } from './raceTrack'

// Original silk rows 1, 3 and 4. Epona wears the black number disc.
export const horses = ['Sakura Dash', 'Epona', 'Symboli Runner', 'Gold Star']
export const genieHorse = 2
export const humanHorses = [1, 3, 4]
export type Slow = 'hurdle' | 'shock' | 'banana'
type RailAction = 'jump' | 'miss' | 'smash'
type Peel = { progress: number; thrown: number; hit?: number }
export type Runner = {
  number: number
  name: string
  genie: boolean
  backers: string[]
  lead: number
  distance: number
  steps: number
  sprint: boolean
  strideMs: number
  strideEnd: number
  at: number
  clock: number
  rate: number
  next: number
  jumps: boolean[]
  course: ReturnType<typeof courseFor>
  rails: { at: number; action: RailAction }[]
  slowdowns: { start: number; end: number; cause: Slow }[]
  speed: number
  shockRange: number
  slipBoost: number
  nitroUntil: number
  bananaUntil: number
  peels: Peel[]
  crossed?: number
}

export function jumpChance(copies: number) {
  return Math.min(100, 50 + 25 * copies)
}

export function railAction(h: Runner, index: number, elapsed: number): RailAction {
  // After contact, the outcome stays fixed even if the boost starts or expires.
  const hit = h.rails[index]
  if (hit) return hit.action
  if (h.genie || elapsed < h.nitroUntil) return 'smash'
  return h.jumps[index] ? 'jump' : 'miss'
}

export function standings(a: Runner, b: Runner) {
  return b.distance - a.distance || (a.crossed ?? 0) - (b.crossed ?? 0)
}

export function finishOrder(field: Runner[], at: number, total: number, winner: Runner, prediction: number) {
  // Rank partial strides at the winning instant. Earlier finishers stay ahead.
  const compare = (a: Runner, b: Runner) =>
    progressAt(b, at, total) - progressAt(a, at, total) || standings(a, b)
  const order = field.slice().sort(compare)
  const places = order.map((horse) => 1 + order.filter((other) => compare(other, horse) < 0).length)
  const lastRegular = order.filter((horse) => !horse.genie).at(-1)!
  const bonus = compare(field[prediction - 1], lastRegular) === 0
  return { winner, order, places, prediction, bonus }
}

export function slowdownAt(h: Runner, elapsed: number) {
  return h.slowdowns.find(({ start, end }) => start <= elapsed && elapsed < end)
}

function slow(h: Runner, at: number, cause: Slow) {
  const previous = h.slowdowns.at(-1)
  if (previous && previous.end > at) {
    previous.end = at + 1000
    previous.cause = cause
  } else h.slowdowns.push({ start: at, end: at + 1000, cause })
}

const epsilon = 1e-8
// Map a rail or a peel to the horse clock within this stride. The head start
// eases out of the gate, so its first few strides have a curved trajectory.
function contactTime(h: Runner, position: number, total: number) {
  if (position > strideProgress(h, h.strideEnd, total)) return Infinity
  if (!h.lead || h.clock >= 2400) {
    return h.strideEnd - h.strideMs + ((position * total - h.distance) / stepDistance(h, total)) * h.strideMs
  }
  let lo = h.clock,
    hi = h.strideEnd
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (strideProgress(h, mid, total) < position) lo = mid
    else hi = mid
  }
  return hi
}

// Re-anchor before changing speed. Recomputing a deadline never rerolls pace.
function sync(h: Runner, at: number) {
  h.clock = runningTime(h, at)
  h.at = at
}

function schedule(h: Runner, total: number) {
  if (h.crossed !== undefined) {
    h.next = Infinity
    return
  }
  const slow = slowdownAt(h, h.at)
  const nitro = h.nitroUntil > h.at
  const banana = h.bananaUntil > h.at
  h.rate = (slow ? 0.5 : 1) * (nitro ? 1.5 : 1) * (banana ? 1.5 : 1)
  const peel = h.peels.find((p) => p.hit === undefined)
  const obstacle = Math.min(h.course.contacts[h.rails.length] ?? Infinity, peel?.progress ?? Infinity)
  const tick = Math.min(h.strideEnd, contactTime(h, obstacle, total))
  h.next = Math.min(
    h.at + Math.max(0, tick - h.clock) / h.rate,
    slow?.end ?? Infinity,
    nitro ? h.nitroUntil : Infinity,
    banana ? h.bananaUntil : Infinity,
  )
}

export function heat(r: Round, picks: Map<string, number>) {
  const c = r.options.minigames.horseRace
  const total = c.trackUnits
  const genieWishes = r.players.find((p) => p.id === r.genieId)!.wishIds
  const course =
    c.hurdles === false ? { fences: [], contacts: [] } : courseFor(copies(genieWishes, 'hurdles'), r.random)
  // Raise only the fastest end of the uniform stride-duration range.
  function pace(speed: number) {
    const fast = 0.8 / (1 + 0.15 * speed)
    return c.strideMs * (fast + (1.2 - fast) * r.random())
  }
  const powers = new Map(
    r.players.map((p) => [
      p.id,
      {
        nitro: copies(p.wishIds, 'nitro'),
        peels: copies(p.wishIds, 'peel'),
      },
    ]),
  )
  const field: Runner[] = horses.map((name, i) => {
    const number = i + 1
    const genie = number === genieHorse
    const backers = r.players.filter((p) => picks.get(p.id) === number)
    const best = (id: string) => Math.max(0, ...backers.map((p) => copies(p.wishIds, id)))
    const percent = genie ? c.genieLeadPercentPerHuman * (r.players.length - 1) : 0
    const lead = Math.round(total * Math.min(0.4, percent / 100))
    const speed = best('speed')
    const strideMs = pace(speed)
    const shock = genie ? best('shock') : 0
    return {
      number,
      name,
      genie,
      backers: backers.map((p) => p.name),
      lead,
      distance: lead,
      steps: 0,
      sprint: r.twist === 'sprint',
      strideMs,
      strideEnd: strideMs,
      at: 0,
      clock: 0,
      rate: 1,
      next: 0,
      jumps: [],
      course,
      rails: [],
      slowdowns: [],
      speed,
      shockRange: shock * 5,
      slipBoost: best('banana'),
      nitroUntil: 0,
      bananaUntil: 0,
      peels: [],
    }
  })
  // Keep the opening pace draws before the independent jump rolls.
  for (const h of field) {
    if (!h.genie) {
      const bonus = Math.max(
        0,
        ...r.players.map((p) => (picks.get(p.id) === h.number ? copies(p.wishIds, 'jump') : 0)),
      )
      const chance = jumpChance(bonus) / 100
      h.jumps = course.contacts.map(() => r.random() < chance)
    }
    schedule(h, total)
  }
  const times: number[] = []
  let winner: Runner | undefined

  function chargeBackers(h: Runner, cost: number, reason: string) {
    for (const [id, number] of picks)
      if (id !== r.genieId && number === h.number) r.adjustIq(id, -cost, reason)
  }

  function impact(h: Runner, at: number) {
    const progress = progressAt(h, at, total)
    const i = h.rails.length
    if (progress + epsilon >= course.contacts[i]) {
      const action = railAction(h, i, at)
      h.rails.push({ at, action })
      if (action === 'miss') {
        slow(h, at, 'hurdle')
        chargeBackers(h, 2, 'Hit a fence')
      }
      if (h.shockRange) {
        for (const other of field) {
          if (other.genie || other.crossed !== undefined) continue
          const gap = Math.abs(progressAt(other, at, total) - progress) * total
          if (gap > h.shockRange + epsilon) continue
          sync(other, at)
          slow(other, at, 'shock')
          schedule(other, total)
        }
      }
    }
    for (const peel of h.peels) {
      if (peel.hit !== undefined || peel.progress > progress + epsilon) continue
      peel.hit = at
      if (h.slipBoost) h.bananaUntil = Math.max(at, h.bananaUntil) + 1000 * h.slipBoost
      else {
        slow(h, at, 'banana')
        chargeBackers(h, 5, 'Banana slip')
      }
    }
  }

  // Only physical events move a clock anchor. A slow frame and a fast frame
  // process the same contacts, changes of pace, boosts and finish ties.
  function advance(elapsed: number) {
    while (!winner) {
      const at = Math.min(...field.map((h) => h.next))
      if (at > elapsed) break
      const due = field.filter((h) => h.next === at)
      const finishers: Runner[] = []
      for (const h of due) {
        sync(h, at)
        impact(h, at)
        if (h.clock >= h.strideEnd - epsilon) {
          h.clock = h.strideEnd
          h.distance += stepDistance(h, total)
          h.steps++
          if (h.backers.length) {
            if (h.distance >= total / 2) times[2] ??= at
            if (h.distance >= total * 0.75) times[1] ??= at
          }
          if (h.distance === total) {
            h.crossed = at
            if (h.backers.length) finishers.push(h)
          } else {
            if (h.steps % 8 === 0) h.strideMs = pace(h.speed)
            h.strideEnd += h.strideMs
          }
        }
        schedule(h, total)
      }
      if (finishers.length) {
        winner = finishers.length === 1 ? finishers[0] : finishers[Math.floor(r.random() * finishers.length)]
        for (const h of field) if (h !== winner && !h.genie) chargeBackers(h, 5, 'Horse lost')
        times[0] = at
      }
    }
    return winner
  }

  function use(id: string, message: Record<string, unknown>, at: number) {
    const owner = powers.get(id)
    const horse = picks.get(id)
    if (!owner || !horse || advance(at)) return false
    if ('nitro' in message && !('peel' in message)) {
      const h = field[horse - 1]
      // The remaining count doubles as a single-use token for this round.
      if (!owner.nitro || owner.nitro !== message.nitro || h.crossed !== undefined) return false
      owner.nitro--
      sync(h, at)
      h.nitroUntil = Math.max(at, h.nitroUntil) + 2000
      schedule(h, total)
    } else if (
      owner.peels &&
      message.peels === owner.peels &&
      typeof message.peel === 'number' &&
      !('nitro' in message)
    ) {
      const h = field.find((runner) => runner.number === message.peel && runner.crossed === undefined)
      if (!h) return false
      owner.peels--
      sync(h, at)
      const here = progressAt(h, at, total)
      h.peels.push({ progress: here + Math.min(6 / total, (1 - here) / 2), thrown: at })
      schedule(h, total)
    } else return false
    return true
  }
  return { field, times, advance, powers, use }
}
