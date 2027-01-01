import { games, type GameId } from '../catalog'
import { createBus } from '../events'
import { createGame, validateGameState, type GameState, type Intermission } from '../gameState'
import { setReward, showdownThreshold } from '../progressionRules'
import { restorePlayer } from '../players'
import { createWishes } from '../wishes'
import type { Options, Side } from '../types'

const seats = (names: string[]) => names.map((name, i) => ({ name, id: 'demo-' + i }))
export const players = seats(['Grant', 'Peaches', 'Olive', 'Pip'])

export function scenario(base: Options, opener: string, roster = players) {
  const settings = structuredClone(base)
  const m = settings.minigames
  settings.wheel.spinSeconds = Math.min(6, settings.wheel.spinSeconds)
  m.asyncChess.durationSeconds = Math.min(25, m.asyncChess.durationSeconds)
  m.dontSpill.durationSeconds = Math.min(20, m.dontSpill.durationSeconds)
  m.punching.durationSeconds = Math.min(10, m.punching.durationSeconds)
  const state = createGame(roster, settings, { games })
  // A bookmarked demo can refer to a game that has since left the wheel.
  if (settings.wheel.disabled.includes(opener)) opener = 'horseRace'
  if (!settings.wheel.disabled.includes(opener)) state.game = opener
  if (['penguins', 'thingThing', 'templeRun', 'heartAttack'].includes(state.game)) state.genie = roster[0].id
  return state
}

type Loadout = {
  stats?: Partial<Options['startingStats']>
  hasOrangeHead?: boolean
  wishes?: readonly (keyof Options['wishes'])[]
}
type Position = {
  game: GameId
  round: number
  set: number
  genie: string
  genieousness?: number
  humanity?: number
  previousWinner?: Side
  score?: Record<Side, number>
  modifier?: { id: string; side: Side }
  players: Record<string, Loadout>
}

// Scenarios describe a position by name. The normal award paths create wish listeners.
export function readyScenario(options: Options, position: Position): GameState {
  return buildPosition(options, position, 'ready')
}

// Grant just won as Genie.
export function nakamaScenario(options: Options): GameState {
  const settings = structuredClone(options)
  settings.popups.chancePerPlayerPercent = 0
  return buildPosition(
    settings,
    {
      game: 'horseRace',
      round: 3,
      genieousness: setReward.genieousness,
      set: 2,
      genie: 'Grant',
      previousWinner: 'genie',
      players: { Grant: { wishes: ['myNakama'] }, Peaches: {}, Olive: {}, Pip: {} },
    },
    'partner',
  )
}

// Four Genie wins and four human wins, ending with a one-off.
export function showdownScenario(options: Options): GameState {
  const state = scenario(options, 'heartAttack')
  const result: GameState = {
    ...state,
    phase: 'showdownReady',
    until: 0,
    genie: players[0].id,
    genieousness: showdownThreshold,
    humanity: 4 * setReward.humanity,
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
  const genie = roster.find((p) => p.name === position.genie)
  if (!genie) throw Error('Unknown scenario player ' + position.genie)
  const live = state.players.map(restorePlayer)
  const wishes = createWishes(state.options, live, createBus(), Math.random, state.wishes)
  for (const player of live) {
    const loadout = position.players[player.name]
    Object.assign(player.stats, loadout.stats)
    if (loadout.hasOrangeHead) {
      player.hasOrangeHead = true
      player.stats.iq = 0
    }
    for (const id of loadout.wishes ?? []) wishes.grant(player, id)
  }
  let stage: Intermission = { phase: 'ready' }
  if (phase === 'partner') {
    const partners = wishes.partnerChoices()
    stage = {
      phase,
      choices: partners.map(({ playerId }) => [playerId, { draft: [], locked: false }]),
      reveal: partners.map(({ playerId, wish }) => ({
        name: live.find((p) => p.id === playerId)!.name,
        cards: [wish],
      })),
    }
  }
  const result: GameState = {
    ...state,
    ...stage,
    until: phase === 'partner' ? state.options.choices.timeoutSeconds * 1000 : 0,
    players: live.map((p) => p.checkpoint()),
    genieousness: position.genieousness ?? 0,
    humanity: position.humanity ?? 0,
    number: position.round,
    set: position.set,
    winner: position.previousWinner,
    genie: genie.id,
    humanWins: position.score?.humans ?? 0,
    genieWins: position.score?.genie ?? 0,
    modifier: structuredClone(position.modifier),
    wishes: wishes.checkpoint(),
  }
  validateGameState(result, games)
  return result
}
