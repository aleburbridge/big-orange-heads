import { check, count, time } from '../checkpoint'
import type { Options, Random } from '../types'

type Settings = Options['popups']
export const games = ['simonSays', 'bopIt', 'confusingColorTap', 'popAllTheBubbles'] as const
export const randomKinds = ['betNow', ...games] as const
export type GameKind = (typeof games)[number]
export const colors = ['Red', 'Green', 'Blue', 'Yellow']
export const gestures = ['tap', 'up', 'right', 'down', 'left'] as const
export type Gesture = (typeof gestures)[number]
export const bubbleCells = 12
type Attempt =
  | { kind: 'simonSays'; order: number[]; respondAt: number; step: number }
  | { kind: 'bopIt'; actions: Gesture[]; step: number }
  | { kind: 'confusingColorTap'; word: number; ink: number }
  | { kind: 'popAllTheBubbles'; cells: number[]; popped: boolean[] }

export type Challenge = Attempt & { start: number; until: number }

// Shuffle a fresh board or action list, without touching the source array.
function shuffle<T>(items: readonly T[], random: Random) {
  const pool = items.slice()
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool
}

export function startChallenge(kind: GameKind, opts: Settings, start: number, random: Random): Challenge {
  switch (kind) {
    case 'simonSays': {
      const { sequenceLength, cueMs, gapMs, responseSeconds } = opts[kind]
      const order = Array.from({ length: sequenceLength }, () => Math.floor(random() * colors.length))
      const firstCue = start + 5000
      const respondAt = firstCue + sequenceLength * (cueMs + gapMs)
      return { kind, start: firstCue, order, step: 0, respondAt, until: respondAt + responseSeconds * 1000 }
    }
    case 'bopIt': {
      const { actionCount, secondsPerAction } = opts[kind]
      const actions = shuffle(gestures, random).slice(0, actionCount)
      return { kind, actions, step: 0, start, until: start + secondsPerAction * 1000 }
    }
    case 'confusingColorTap': {
      const [word, ink] = shuffle(
        colors.map((_, i) => i),
        random,
      )
      return { kind, start, word, ink, until: start + opts[kind].responseSeconds * 1000 }
    }
    case 'popAllTheBubbles': {
      const { count, lifetimeSeconds, spawnIntervalMs } = opts[kind]
      // The same spot cannot be needed again until its previous bubble is gone.
      const cells = shuffle(
        Array.from({ length: bubbleCells }, (_, i) => i),
        random,
      )
      return {
        kind,
        start,
        cells,
        popped: Array<boolean>(count).fill(false),
        until: start + (count - 1) * spawnIntervalMs + lifetimeSeconds * 1000,
      }
    }
  }
}

export function expired(game: Challenge, opts: Settings, now: number) {
  if (now >= game.until) return true
  if (game.kind !== 'popAllTheBubbles') return false
  const { spawnIntervalMs, lifetimeSeconds } = opts[game.kind]
  const first = game.popped.indexOf(false)
  return first >= 0 && now >= game.start + first * spawnIntervalMs + lifetimeSeconds * 1000
}

export function answer(game: Challenge, opts: Settings, now: number, step: unknown, value: unknown) {
  if (expired(game, opts, now)) return 'lost'
  switch (game.kind) {
    case 'simonSays':
    case 'confusingColorTap': {
      if (typeof value !== 'number' || !Number.isInteger(value) || !colors[value]) return
      if (game.kind === 'confusingColorTap') return value === game.word ? 'won' : 'lost'
      if (now < game.respondAt || step !== game.step) return
      if (value !== game.order[game.step]) return 'lost'
      if (++game.step === game.order.length) return 'won'
      break
    }
    case 'bopIt': {
      if (step !== game.step || !gestures.some((v) => v === value)) return
      if (value !== game.actions[game.step]) return 'lost'
      if (++game.step === game.actions.length) return 'won'
      game.start = now
      game.until = now + opts[game.kind].secondsPerAction * 1000
      break
    }
    case 'popAllTheBubbles': {
      if (typeof value !== 'number' || !Number.isInteger(value) || game.popped[value] !== false) return
      if (now < game.start + value * opts[game.kind].spawnIntervalMs) return
      game.popped[value] = true
      if (!game.popped.includes(false)) return 'won'
    }
  }
  return 'progress'
}

export function validateChallenge(c: Challenge, kind: GameKind, options: Settings) {
  check(c.kind === kind && time(c.start) && time(c.until) && c.start < c.until, 'challenge')
  switch (c.kind) {
    case 'bopIt':
      check(
        count(c.step) &&
          c.step < c.actions.length &&
          c.actions.length === options.bopIt.actionCount &&
          c.actions.every((a) => gestures.includes(a)),
        'gesture step',
      )
      break
    case 'simonSays':
      check(
        count(c.step) &&
          c.step < c.order.length &&
          time(c.respondAt) &&
          c.respondAt >= c.start &&
          c.respondAt < c.until &&
          c.order.length === options.simonSays.sequenceLength &&
          c.order.every((n) => count(n) && n < colors.length),
        'Simon step',
      )
      break
    case 'confusingColorTap':
      check(
        [c.word, c.ink].every((n) => count(n) && n < colors.length) && c.word !== c.ink,
        'conflicting colors',
      )
      break
    case 'popAllTheBubbles':
      check(
        c.cells.length === bubbleCells &&
          new Set(c.cells).size === bubbleCells &&
          c.cells.every((n) => count(n) && n < bubbleCells) &&
          c.popped.length === options.popAllTheBubbles.count &&
          c.popped.every((p) => typeof p === 'boolean'),
        'bubbles',
      )
  }
}
