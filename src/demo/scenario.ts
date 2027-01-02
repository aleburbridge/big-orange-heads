import { games, showdownIds, showdowns } from '../catalog'
import { genieHearts } from '../messages'
import { createGame, validSize, type GameState } from '../gameState'
import type { Options } from '../types'
import { demos } from './definitions'
import type { Preset } from './presets'

export const roster = ['Grant', 'Peaches', 'Olive', 'Pip', 'Lemon', 'Kit', 'Scout', 'Fig'].map((name, i) => ({
  name,
  id: 'demo-' + i,
}))
export const players = roster.slice(0, 4)

export function readyState(options: Options, game: string, seats = players): GameState {
  const state = createGame(seats, options, { games, random: game === 'reign' ? undefined : () => 0 })
  if (game === 'reign') return state
  // Direct presets start with an established Genie.
  const base = { ...state, genie: seats[0].id, hearts: genieHearts, reign: 1 }
  if (showdownIds.includes(game))
    return { ...base, phase: 'showdownReady', game, number: 3, hearts: 0, until: 0, winner: 'humans' }
  return { ...base, phase: 'ready', game, twist: games[game].twists[0].id, until: 0 }
}

export function scenario(options: Options, game: string, seats = players) {
  const state = readyState(options, game, seats)
  // A solo match can go on to play any game. Ready previews use the original settings.
  for (const demo of Object.values(demos)) demo.tuneSolo?.(state.options)
  return state
}

export const demoMenu = [
  ...showdownIds.map((id) => ({ id, title: showdowns[id].title })),
  { id: 'reign', title: 'Full reign' },
  ...Object.entries(games).map(([id, game]) => ({ id, title: game.title })),
]

const presets = new Map<string, { game: string; setup: Preset }>()
for (const [game, demo] of Object.entries(demos)) {
  for (const [alias, setup] of Object.entries(demo.presets)) {
    if (alias === 'reign' || presets.has(alias)) throw Error('Duplicate demo preset ' + alias)
    presets.set(alias, { game, setup })
  }
}

export function initialDemo(options: Options, params: URLSearchParams) {
  const alias = params.get('demo') ?? ''
  if (alias === 'reign') return scenario(options, 'reign')
  const { game, setup } = presets.get(alias) ?? presets.get('')!
  return setup((count = players.length) => {
    const seats = Number.isInteger(count) && validSize(count) ? roster.slice(0, count) : players
    return scenario(options, game, seats)
  }, params)
}
