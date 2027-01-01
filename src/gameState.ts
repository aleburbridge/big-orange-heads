import type { Game, Options, PlayerState, Random, Side } from './types'
import type { Prompt } from './prompts'
import { createPlayer, validatePlayer } from './players'
import { initialWishes, validateWishState, type WishState } from './wishes'
import { initialBonuses, type BonusState } from './extras/host'

import { validateProgression } from './progressionRules'
import { checkIds } from './checkpoint'
import { validateSettings } from './options'
import { validateBonusState } from './extras/validate'

type Drafts = [string, Pick<Prompt, 'draft' | 'locked'>][]
type Ballot = { id: string; label: string }
export type Reveal = { name: string; cards: string[] }[]
export type Intermission =
  | { phase: 'spin' | 'ready' | 'showdownReady' | 'victory' }
  | { phase: 'handoff'; previousGenie: string }
  | { phase: 'wish'; choices: Drafts; iqChanges: [string, number][]; summary: string }
  | { phase: 'partner'; choices: Drafts; reveal: Reveal }
  | { phase: 'reveal'; reveal: Reveal }
  | { phase: 'vote'; choices: Drafts; ballots: Ballot[] }

// Host-only data. Runtime identities, listeners and a running minigame never cross this boundary.
export type GameState = Intermission & {
  options: Options
  players: PlayerState[]
  wishes: WishState
  bonuses: BonusState
  elapsed: number
  until: number
  disconnected: string[]
  ready: string[]
  game: string
  number: number
  set: number
  genie: string
  genieousness: number
  humanity: number
  genieWins: number
  humanWins: number
  winner?: Side
  modifier?: { id: string; side: Side }
}

type Seat = Pick<PlayerState, 'id' | 'name' | 'mask'>

export const minPlayers = 3
export const maxPlayers = 8
export const playerRange = `${minPlayers}–${maxPlayers}`
export const validSize = (n: number) => n >= minPlayers && n <= maxPlayers

export function checkRoster(roster: readonly Seat[]) {
  if (!validSize(roster.length) || new Set(roster.map((p) => p.id)).size !== roster.length)
    throw Error(`Need ${playerRange} different players`)
}

export function createGame(
  roster: readonly Seat[],
  options: Options,
  { games, random = Math.random }: { games: Record<string, Game>; random?: Random },
): GameState {
  checkRoster(roster)
  const wheel = Object.keys(games)
  if (!wheel.length) throw Error('No minigames available for wheel')
  const players = roster.map((p) => createPlayer(p.id, p.name, options.startingStats, p.mask).checkpoint())
  const genie = players[Math.floor(random() * players.length)].id
  const wishes = initialWishes(options, players.length, random)
  return structuredClone({
    options,
    players,
    wishes,
    bonuses: initialBonuses(options),
    phase: 'spin',
    game: wheel[Math.floor(random() * wheel.length)],
    elapsed: 0,
    until: options.wheel.spinSeconds * 1000,
    disconnected: [],
    ready: [],
    number: 1,
    set: 1,
    genie,
    genieousness: 0,
    humanity: 0,
    genieWins: 0,
    humanWins: 0,
  } satisfies GameState)
}

export function validateGameState(state: GameState, games: Record<string, Game>) {
  const { players, genie, options, phase, ready, disconnected } = state
  checkRoster(players)
  validateSettings(options, games)
  for (const p of players) validatePlayer(p)
  const ids = players.map((p) => p.id)
  checkIds('disconnected seats', disconnected, ids)
  checkIds(
    'ready seats',
    ready,
    ids.filter((id) => !disconnected.includes(id)),
  )
  const recipients = validateProgression(state, games)
  validateWishState(
    state.wishes,
    options,
    players,
    recipients,
    genie,
    state.phase === 'partner' ? state.choices.map(([id]) => id) : [],
    phase === 'victory',
  )
  validateBonusState(state.bonuses, players, options, phase, genie)
}
