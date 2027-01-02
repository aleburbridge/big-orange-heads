import { showdownIds } from '../showdown/titles'
import { arsenal } from '../arcade/heart/arsenal'
import { games } from '../catalog'
import { genieHearts } from '../messages'
import { createGame, validSize, type GameState } from '../gameState'
import type { Options } from '../types'
export const roster = ['Grant', 'Peaches', 'Olive', 'Pip', 'Lemon', 'Kit', 'Scout', 'Fig'].map((name, i) => ({
  name,
  id: 'demo-' + i,
}))
export const players = roster.slice(0, 4)
export function scenario(options: Options, game: string, roster = players): GameState {
  const state = createGame(roster, options, { games, random: game === 'reign' ? undefined : () => 0 })
  state.options.minigames.asyncChess.durationSeconds = Math.min(
    50,
    state.options.minigames.asyncChess.durationSeconds,
  )
  if (game === 'reign') return state
  // Direct presets start with an established Genie.
  const base = { ...state, genie: roster[0].id, hearts: genieHearts, reign: 1 }
  if (showdownIds.includes(game))
    return { ...base, phase: 'showdownReady', game, number: 3, hearts: 0, until: 0, winner: 'humans' }
  return { ...base, phase: 'ready', game, twist: games[game].twists[0].id, until: 0 }
}
export const showdownScenario = (options: Options) => scenario(options, 'bumperBalls')

export function omegaWishes(settings: Options) {
  const state = scenario(settings, 'heartAttack')
  state.options.minigames.heartAttack.initialEnergy = 100
  for (const p of state.players)
    p.wishIds =
      p.id === state.genie
        ? ['goo', 'efficient', 'beam', 'heated', 'reserves', 'rhythm', 'pierce']
        : ['dash', 'air', 'warmth', 'stone', 'dumb', 'helium', 'shield']
  return state
}

export function omegaArsenal(settings: Options) {
  const state = scenario(settings, 'heartAttack')
  const c = state.options.minigames.heartAttack
  c.initialEnergy = 100
  c.energyPerSecond = 40
  c.genieHealth = 8000
  c.runnerHealth = 500
  state.players[0].wishIds = ['goo', ...arsenal.map((m) => m.id)]
  return state
}

export function omegaRunners(settings: Options) {
  const state = scenario(settings, 'heartAttack')
  const [, peaches, olive, pip] = state.players
  peaches.wishIds = ['chamber', 'afterimage', 'nakama']
  peaches.nakama = olive.id
  olive.wishIds = ['saw', 'potato', 'overtime']
  pip.wishIds = ['education', 'galaxy', 'quake']
  return state
}

// Exercise each hive layout with ordinary seats and the production twist list.
export function geenScenario(options: Options, params: URLSearchParams) {
  const count = Number(params.get('seats'))
  const seats = Number.isInteger(count) && validSize(count) ? roster.slice(0, count) : players
  const state = scenario(options, 'geen', seats)
  const twist = games.geen.twists.find((t) => t.id === params.get('twist'))
  if (twist) state.twist = twist.id
  if (params.has('builds')) {
    state.players[0].wishIds = ['size', 'orbit', 'fireball', 'charge', 'mines']
    state.players[1].wishIds = ['flight', 'tailwind', 'plummet', 'stamina']
    state.players[2].wishIds = ['punt', 'boot', 'rubber']
  }
  return state
}
