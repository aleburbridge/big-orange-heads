import { showdownIds } from './showdown/catalog'
import { genieHearts } from './messages'
import type { Game, Options, PlayerState, Random, Rarity, Side } from './types'
import { menu, type Offer } from './wishes'
import { validateSettings } from './options'
import { validateProgression } from './progressionRules'
import { isMask } from './genie/selection'
import { check, checkIds, count } from './checkpoint'

export type Decision = {
  phase: 'game' | 'twist' | 'wish'
  offers: Offer[]
  summary?: string
  iqChanges?: [string, number][]
}
export type Intermission =
  | Decision
  | { phase: 'ready' | 'showdownReady' | 'victory' | 'handoff' }
  | { phase: 'reveal'; reveal: { name: string; cards: { name: string; rarity: Rarity | 'head' }[] }[] }
export type Position = {
  options: Options
  players: PlayerState[]
  until: number
  game: string
  twist: string
  number: number
  reign: number
  genie: string
  hearts: number
  winner?: Side
}
export type GameState = Position & Intermission & { elapsed: number; disconnected: string[]; ready: string[] }
export type Seat = Pick<PlayerState, 'id' | 'name' | 'mask'>
export const minPlayers = 3,
  maxPlayers = 8
export const playerRange = minPlayers + '–' + maxPlayers
export const validSize = (n: number) => n >= minPlayers && n <= maxPlayers
export function checkRoster(roster: readonly Seat[]) {
  if (
    !validSize(roster.length) ||
    roster.some((p) => !p.id) ||
    new Set(roster.map((p) => p.id)).size !== roster.length
  )
    throw Error('Need ' + playerRange + ' different players')
}

export const genieousnessPerReign = 10
export const genieousnessPerWin = 5

export function newReign(
  roster: readonly (Seat & { genieousness?: number })[],
  genie: string,
  options: Options,
) {
  const players: PlayerState[] = roster.map(({ id, name, mask, genieousness = 0 }) => ({
    id,
    name,
    mask,
    iq: options.iq.start,
    genieousness: genie ? genieousness + (id === genie ? genieousnessPerReign : 0) : 0,
    wishIds: [],
    hasOrangeHead: false,
  }))
  return { players, genie, game: '', twist: '', hearts: genieHearts, number: 1, winner: undefined }
}
export function gameChoice(genie: string, games: Record<string, Game>): Decision {
  const list = Object.entries(games).map(([id, g]) => ({ id, name: g.title, text: g.instructions }))
  return { phase: 'game', offers: [menu(genie, list)] }
}
export const drawShowdown = (random: Random) => showdownIds[Math.floor(random() * showdownIds.length)]

export function createGame(
  roster: readonly Seat[],
  options: Options,
  { games, random = Math.random }: { games: Record<string, Game>; random?: Random },
): GameState {
  checkRoster(roster)
  if (!Object.keys(games).length) throw Error('No minigames available')
  // Reign zero has no outgoing Genie. Seat IDs are always nonempty.
  return structuredClone({
    ...newReign(roster, '', options),
    phase: 'showdownReady',
    game: drawShowdown(random),
    hearts: 0,
    options,
    reign: 0,
    elapsed: 0,
    until: 0,
    ready: [],
    disconnected: [],
  })
}

export function validateGameState(s: GameState, games: Record<string, Game>) {
  const { players, ready, disconnected, options } = s
  checkRoster(players)
  validateSettings(options, games)
  const ids = players.map((p) => p.id)
  check(s.reign === 0 ? s.genie === '' : ids.includes(s.genie), 'Genie')
  for (const p of players) {
    check(count(p.genieousness), 'Genieousness')
    check(
      typeof p.id === 'string' &&
        p.id.length &&
        typeof p.name === 'string' &&
        (p.mask === undefined || isMask(p.mask)),
      'player identity',
    )
    check(
      count(p.iq) &&
        typeof p.hasOrangeHead === 'boolean' &&
        (!p.hasOrangeHead || (!p.iq && p.id !== s.genie)),
      'IQ or head',
    )
  }
  checkIds('disconnected seats', disconnected, ids)
  checkIds(
    'ready seats',
    ready,
    ids.filter((id) => !disconnected.includes(id)),
  )
  validateProgression(s, games)
}
