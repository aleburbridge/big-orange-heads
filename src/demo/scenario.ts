import { games, type GameId } from '../catalog'
import { createBus } from '../events'
import { createBonuses } from '../extras/host'
import { createGame, validateGameState, type GameState } from '../gameState'
import { restorePlayer } from '../players'
import { createWishes } from '../wishes'
import type { Options, Side } from '../types'

const seats = (names: string[]) => names.map((name, i) => ({ name, id: 'demo-' + i }))
export const players = seats(['Grant', 'Peaches', 'Olive', 'Pip'])

export function scenario(base: Options, opener: string, roster = players) {
  const settings = structuredClone(base)
  const m = settings.minigames
  settings.wheel.spinSeconds = Math.min(1.5, settings.wheel.spinSeconds)
  m.horseRace.trackUnits = Math.min(24, m.horseRace.trackUnits)
  m.asyncChess.durationSeconds = Math.min(25, m.asyncChess.durationSeconds)
  m.dontSpill.durationSeconds = Math.min(10, m.dontSpill.durationSeconds)
  m.punching.durationSeconds = Math.min(10, m.punching.durationSeconds)
  const state = createGame(roster, settings, { games })
  state.game = opener
  return state
}

type Loadout = {
  stats?: Partial<Options['startingStats']>
  hasOrangeHead?: boolean
  wishes?: readonly (keyof Options['wishes'])[]
  relics?: readonly (keyof Options['relics'])[]
}
type Position = {
  game: GameId
  round: number
  set: number
  genie: string
  genieousness?: number
  humanity?: number
  previousGenie?: string
  previousWinner?: Side
  score?: Record<Side, number>
  modifier?: { id: string; side: Side }
  players: Record<string, Loadout>
}

// Scenarios describe a position by name. The normal award paths create listeners and schedules.
export function readyScenario(options: Options, position: Position): GameState {
  return buildPosition(options, position, 'ready')
}

// Grant just won as Genie. All three humans earned Battle Cry in the last set.
export function nakamaScenario(options: Options): GameState {
  const settings = structuredClone(options)
  settings.relics.battleCry.intervalSeconds = [3, 3]
  settings.popups.chancePerPlayerPercent = 0
  const human = { relics: ['battleCry'] } as const
  return buildPosition(
    settings,
    {
      game: 'horseRace',
      round: 3,
      genieousness: 25,
      set: 2,
      genie: 'Grant',
      previousWinner: 'genie',
      players: { Grant: { wishes: ['myNakama'] }, Peaches: human, Olive: human, Pip: human },
    },
    'partner',
  )
}

// Four Genie wins and four human wins, ending with a one-off.
export function showdownScenario(options: Options): GameState {
  const state = scenario(options, 'phoneThrow')
  const result: GameState = {
    ...state,
    phase: 'showdownReady',
    until: 0,
    genie: players[0].id,
    genieousness: 100,
    humanity: 12,
    set: 8,
    number: 9,
    humanWins: 1,
    winner: 'humans',
  }
  validateGameState(result, games)
  return result
}
function buildPosition(options: Options, position: Position, phase: 'ready' | 'partner'): GameState {
  const roster = seats(Object.keys(position.players))
  const state = scenario(options, position.game, roster)
  const idFor = (name: string) => {
    const seat = roster.find((p) => p.name === name)
    if (!seat) throw Error('Unknown scenario player ' + name)
    return seat.id
  }
  const live = state.players.map(restorePlayer)
  const bus = createBus()
  const wishes = createWishes(state.options, live, bus, Math.random, state.wishes)
  const bonuses = createBonuses(
    {
      options: state.options,
      players: live,
      genie: () => idFor(position.genie),
      emit: bus.emit,
      now: () => state.elapsed,
      random: Math.random,
    },
    state.bonuses,
  )
  for (const player of live) {
    const loadout = position.players[player.name]
    Object.assign(player.stats, loadout.stats)
    if (loadout.hasOrangeHead) {
      player.hasOrangeHead = true
      player.stats.iq = 0
    }
    for (const id of loadout.wishes ?? []) wishes.grant(player, id)
    for (const id of loadout.relics ?? []) bonuses.acquire(player, id)
  }
  const perk = position.modifier
  const selected = perk && games[position.game].modifierOptions?.(perk.side).find((m) => m.id === perk.id)
  if (perk && !selected) throw Error('Unknown scenario modifier ' + perk.id)
  const result: GameState = {
    ...state,
    players: live.map((p) => p.checkpoint()),
    ...(phase === 'ready'
      ? { phase, until: 0 }
      : {
          phase,
          choices: wishes
            .partnerChoices()
            .map(
              ({ playerId }) =>
                [playerId, { draft: [], locked: false }] as [string, { draft: number[]; locked: boolean }],
            ),
          reveal: wishes
            .partnerChoices()
            .map((c) => ({ name: live.find((p) => p.id === c.playerId)!.name, cards: [c.wish] })),
          until: state.options.choices.timeoutSeconds * 1000,
        }),
    genieousness: position.genieousness ?? 0,
    humanity: position.humanity ?? 0,
    number: position.round,
    set: position.set,
    winner: position.previousWinner,
    genie: idFor(position.genie),
    previousGenie: position.previousGenie ? idFor(position.previousGenie) : '',
    humanWins: position.score?.humans ?? 0,
    genieWins: position.score?.genie ?? 0,
    modifier: selected && perk ? { ...selected, side: perk.side } : undefined,
    wishes: wishes.checkpoint(),
    bonuses: bonuses.checkpoint(),
  }
  validateGameState(result, games)
  return result
}
