import { games } from '../catalog'
import { genieousnessPerReign, genieousnessPerWin, type GameState } from '../gameState'
import { catalogFor, offer } from '../wishes'
import { arsenal } from '../arcade/heart/arsenal'

type Start = (seats?: number) => GameState
export type Preset = (start: Start, params: URLSearchParams) => GameState
export const standard: Preset = (start) => start()

export function midgame(start: Start) {
  const state = start()
  state.genie = state.players[3].id
  state.players[0].genieousness = 0
  state.players[3].genieousness = genieousnessPerReign + 2 * genieousnessPerWin
  state.number = 4
  state.hearts = 1
  state.players[0].iq = 0
  state.players[0].hasOrangeHead = true
  state.players[1].iq = 60
  state.players[2].iq = 65
  state.players[0].wishIds = ['peel', 'peel', 'nitro', 'nitro']
  state.players[1].wishIds = ['jump', 'speed', 'nitro']
  state.players[2].wishIds = ['peel', 'banana', 'speed']
  state.players[3].wishIds = ['shock', 'nitro', 'peel']
  return state
}

export function headWish(start: Start): GameState {
  const state = midgame(start)
  state.players[0].hasOrangeHead = false
  const genie = state.players[3]
  genie.genieousness += genieousnessPerWin
  return {
    ...state,
    phase: 'wish',
    winner: 'genie',
    summary: '',
    until: state.options.choices.timeoutSeconds * 1000,
    iqChanges: state.players.map((p) => [p.id, p.id === state.genie ? 0 : -genie.genieousness]),
    offers: state.players.map((p) =>
      offer(
        p,
        catalogFor(games[state.game], p, state.genie, state.twist, true),
        state.players.length - 1,
        p.id === state.genie ? 3 : 5,
        Math.random,
        p === state.players[0],
      ),
    ),
  }
}

export function omegaWishes(start: Start) {
  const state = start()
  state.options.minigames.heartAttack.initialEnergy = 100
  for (const p of state.players)
    p.wishIds =
      p.id === state.genie
        ? ['goo', 'efficient', 'beam', 'heated', 'reserves', 'rhythm', 'pierce']
        : ['dash', 'air', 'warmth', 'stone', 'dumb', 'helium', 'shield']
  return state
}

export function omegaArsenal(start: Start) {
  const state = start()
  const c = state.options.minigames.heartAttack
  c.initialEnergy = 100
  c.energyPerSecond = 40
  c.genieHealth = 8000
  c.runnerHealth = 500
  state.players[0].wishIds = ['goo', ...arsenal.map((m) => m.id)]
  return state
}

export function omegaRunners(start: Start) {
  const state = start()
  const [, peaches, olive, pip] = state.players
  peaches.wishIds = ['chamber', 'afterimage', 'nakama']
  peaches.nakama = olive.id
  olive.wishIds = ['saw', 'potato', 'overtime']
  pip.wishIds = ['education', 'galaxy', 'quake']
  return state
}

// Exercise each hive layout with ordinary seats and the production twist list.
export function geenScenario(start: Start, params: URLSearchParams) {
  const state = start(Number(params.get('seats')))
  const twist = games.geen.twists.find((t) => t.id === params.get('twist'))
  if (twist) state.twist = twist.id
  if (params.has('builds')) {
    state.players[0].wishIds = ['size', 'orbit', 'fireball', 'charge', 'mines']
    state.players[1].wishIds = ['flight', 'tailwind', 'plummet', 'stamina']
    state.players[2].wishIds = ['punt', 'boot', 'rubber']
  }
  return state
}
