import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { createGame } from '../src/gameState'
import { setReward, showdownThreshold } from '../src/progressionRules'
import { Session } from '../src/session'
import { DemoTable } from '../src/demo/table'
import { nakamaScenario, scenario, readyScenario, showdownScenario } from '../src/demo/scenario'
import { midgame } from '../src/demo/midgame'
import { flightMs, type Snapshot } from '../src/messages'
import { createArena } from '../src/arcade/thing/match'
import { cards } from '../src/arcade/thing/world'
import { arenaMove } from '../src/demo/thingBot'
import { createRace, hz, introTicks } from '../src/arcade/temple/match'
import { templeMove } from '../src/demo/templeBot'
import { createMatch } from '../src/arcade/penguins/match'
import { penguinMove } from '../src/demo/penguinBot'

const fullCatalog = { ...defaults, wheel: { ...defaults.wheel, disabled: [] } }

it('falls back to Playing the Ponies for a disabled demo preset', () => {
  expect(scenario(defaults, 'thingThing').game).toBe('horseRace')
})

it.each([4, 8])('plays a snowball fight with %i seats using only phone controls', (count) => {
  const roster = Array.from({ length: count }, (_, i) => ({ name: 'Seat ' + i, id: '' + i }))
  const state = scenario(defaults, 'penguins', roster)
  expect(state.genie).toBe(roster[0].id)
  const game = createMatch({
    players: state.players,
    genieId: state.genie,
    options: state.options,
    random: () => 0.5,
  })
  const { seats } = game.state
  for (let tick = 0; tick < 90 * 60 && !game.state.winner; tick++) {
    if (tick % 6 === 0) {
      for (const seat of seats) {
        const move = penguinMove(game.frame(seat), tick / 6)
        if (move) game.input(seat.id, move)
      }
    }
    game.step()
  }
  expect(seats.every((p) => p.shot >= 0)).toBe(true)
  expect(seats.some((p) => p.hit > 0)).toBe(true)
  expect(seats.some((p) => p.out > 0)).toBe(true)
  expect(game.state.winner).toBeDefined()
  expect(penguinMove(game.frame(seats[0]), 1000)).toBeUndefined()
})

it.each(cards.map((_, i) => i))(
  'escapes The Boiler via keycard location %i using ordinary demo inputs',
  (index) => {
    const state = scenario(fullCatalog, 'thingThing')
    const arena = createArena({
      players: state.players,
      genieId: state.genie,
      options: state.options,
      random: () => (index + 0.5) / cards.length,
    })
    const { hero, key } = arena.state
    expect(key).toEqual(cards[index])
    let frame = arena.frame(hero)
    for (let i = 0; i < 5400 && !arena.state.winner; i++) {
      if (i % 4 === 0) frame = arena.frame(hero)
      if (i % 3 === 0) arena.input(hero.id, arenaMove(frame, i))
      arena.step()
    }
    expect(arena.state.winner).toBe('genie')
  },
)

it.each([
  [0, 0.14],
  [1, 0.89],
])('steers Temple Run seat %i to the fish on course roll %f using only phone snapshots', (index, roll) => {
  const state = scenario(defaults, 'templeRun')
  expect(state.genie).toBe(state.players[0].id)
  const race = createRace({
    players: state.players,
    genieId: state.genie,
    options: state.options,
    random: () => roll,
  })
  const runner = race.seats[index]
  const swipes = new Set()
  let frame = race.frame(runner)
  let falls = 0
  // Sample at 15 Hz and make bot decisions every 100 ms.
  for (let tick = 0; tick < 60 * hz && !race.winner; tick++) {
    if (tick % 4 === 0) frame = race.frame(runner)
    if (tick % 6 === 0) {
      const move = templeMove(frame, index, tick + 1)
      if (move) {
        swipes.add(move.swipe)
        race.input(runner.id, move)
      }
    }
    race.step()
    if (runner.runner.fall?.tick === race.tick) falls++
  }
  expect(falls).toBe(1)
  expect(swipes).toEqual(new Set(['left', 'right', 'up', 'down']))
  expect(race.first).toBe(runner)
  // With 5% boosts the bots run for about 40–41 seconds after the entrance.
  const seconds = (race.tick - introTicks) / hz
  expect(seconds).toBeGreaterThan(39)
  expect(seconds).toBeLessThan(43)
  expect(race.frame(runner).xp).toBeGreaterThan(race.course.orbs.length / 2)
  expect(templeMove(race.frame(runner), index, race.tick + 1)).toBeUndefined()
})

it('keeps scenario tuning local to a fresh match', () => {
  const original = structuredClone(defaults)
  const state = scenario(defaults, 'asyncChess')
  expect(state.game).toBe('asyncChess')
  expect(state.players).toHaveLength(4)
  expect(state.options.wheel.spinSeconds).toBe(6)
  expect(state.options.minigames.dontSpill.durationSeconds).toBe(20)
  expect(state.options.minigames.horseRace.trackUnits).toBe(defaults.minigames.horseRace.trackUnits)
  expect(defaults).toEqual(original)
})

it('repeats the chosen one-off in the next set even when the wheel would pick Chess', async () => {
  const state = scenario(fullCatalog, 'punching')
  state.options.choices.timeoutSeconds = 1
  state.options.popups.chancePerPlayerPercent = 0
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  let win!: () => void
  vi.spyOn(games.punching, 'start').mockImplementation(({ finish }) => {
    win = () => finish('genie')
    return {}
  })
  const table = new DemoTable(screen, state, () => {})
  const link = table.connect(() => {})
  try {
    await vi.advanceTimersByTimeAsync(state.until)
    link.send({ type: 'ready', roundId: table.game.roundId })
    await vi.advanceTimersByTimeAsync(flightMs + 5200)
    expect(table.game.cue).toBeUndefined()
    win()
    expect(table.game.cue?.kind).toBe('result')
    await vi.advanceTimersByTimeAsync(5100 + flightMs + 8000 + state.until)
    expect(table.game).toMatchObject({ phase: 'ready', set: 2, game: 'punching' })
  } finally {
    link.close()
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})

it('changes only the current Genie’s mask while keeping the demo seat and round', () => {
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  const state = midgame(defaults)
  const table = new DemoTable(screen, state, () => {})
  const original = table.connect(() => {})
  try {
    table.select(state.players[1].id)
    const updated = table.withGenieMask('oni')
    expect(updated.selected).toBe(table.selected)
    expect(updated.game).toMatchObject({
      phase: 'ready',
      set: 4,
      number: 7,
      genie: state.genie,
      genieMask: 'oni',
    })
    expect(updated.game.players.filter((p) => p.mask)).toMatchObject([{ id: state.genie, mask: 'oni' }])
    expect(table.game.genieMask).toBeUndefined()
    expect(updated.withGenieMask('oni')).toBe(updated)
    const views: Snapshot[] = []
    const link = updated.connect((packet) => {
      if (packet.type === 'state') views.push(packet)
    })
    try {
      expect(views.at(-1)).toMatchObject({ genieMask: 'oni', player: { name: 'Peaches' } })
      expect(views.at(-1)?.wishes).toHaveLength(6)
      updated.select(state.genie)
      expect(views.at(-1)?.player).toMatchObject({ name: 'Pip', mask: 'oni' })
    } finally {
      link.close()
    }
  } finally {
    original.close()
  }
})

it('starts the partner demo with one private choice and leaves normal settings alone', () => {
  const original = structuredClone(defaults)
  const state = nakamaScenario(defaults)
  expect(state).toMatchObject({
    phase: 'partner',
    genieousness: setReward.genieousness,
    choices: [[state.genie, { draft: [], locked: false }]],
    until: defaults.choices.timeoutSeconds * 1000,
    options: { popups: { chancePerPlayerPercent: 0 } },
  })
  expect(defaults).toEqual(original)
})

it('opens the showdown with both earned meters', () => {
  expect(showdownScenario(defaults)).toMatchObject({
    phase: 'showdownReady',
    genieousness: showdownThreshold,
    humanity: 4 * setReward.humanity,
  })
})

it('starts round seven with active wishes', () => {
  const state = midgame(defaults)
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  const table = new DemoTable(screen, JSON.parse(JSON.stringify(state)), () => {})
  const views: Snapshot[] = []
  const link = table.connect((packet) => {
    if (packet.type === 'state') views.push(packet)
  })
  try {
    const view = views.at(-1)!
    expect(view).toMatchObject({
      phase: 'ready',
      number: 7,
      genieousness: 3 * setReward.genieousness,
      game: 'horseRace',
      genieName: 'Pip',
      player: { name: 'Grant' },
    })
    expect(view.wishes).toHaveLength(6)
    expect(view.player.stats.gold).toBe(defaults.startingStats.gold)
    expect(table.game.players[0]).not.toHaveProperty('wishIds')
    expect(table.game).not.toHaveProperty('bus')
  } finally {
    link.close()
  }
})

it('can play an ordinary Ready checkpoint with different seats and a disconnected player', () => {
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  const roster = ['red', 'blue', 'green', 'orange'].map((id) => ({ id, name: id }))
  let clock = 0
  const runtime = { games, screen, clock: () => clock, changed() {}, send() {} }
  const state = createGame(roster, defaults, runtime)
  const original = new Session(state, runtime)
  original.start()
  clock = original.view().until
  original.tick()
  original.input('red', { type: 'ready', roundId: original.view().roundId })
  original.connections(new Set(['red', 'green', 'orange']))
  const saved = original.checkpoint()
  original.dispose()

  const table = new DemoTable(screen, saved, () => {})
  const views: Snapshot[] = []
  const link = table.connect((packet) => {
    if (packet.type === 'state') views.push(packet)
  })
  try {
    expect(table.selected).toBe('blue')
    expect(views.at(-1)).toMatchObject({ phase: 'ready', paused: false, player: { id: 'blue' } })
    expect(table.game.wheel).toEqual(defaults.wheel)
    expect(table.game.ready).toEqual(new Set(['red']))
    const initialBots = table.botSeats
    expect(initialBots).toEqual(new Set(['red', 'green', 'orange']))
    table.select('red')
    expect(table.selected).toBe('blue')
    table.select('green')
    expect(views.at(-1)?.player.id).toBe('green')
    expect(table.botSeats).toEqual(new Set(['red', 'blue', 'orange']))
    expect(table.game.ready).toEqual(new Set(['red']))
    table.select('blue')
    expect(table.selected).toBe('blue')
    expect(table.botSeats).toEqual(initialBots)
    expect(table.game.ready).toEqual(new Set(['red']))
    expect(saved.disconnected).toEqual(['blue'])
  } finally {
    link.close()
  }
})

it('builds a named Ready scenario without relying on roster order or modifier index', () => {
  const state = readyScenario(defaults, {
    game: 'horseRace',
    round: 5,
    set: 2,
    genie: 'Blue',
    score: { humans: 1, genie: 0 },
    modifier: { id: 'gallop', side: 'humans' },
    players: {
      Red: { hasOrangeHead: true, wishes: ['leftmostWish', 'leftmostWish'] },
      Blue: {},
      Green: {},
      Orange: {},
    },
  })
  expect(state.genie).toBe(state.players[1].id)
  expect(state.players[0].stats.iq).toBe(0)
  expect(state.wishes.activations).toHaveLength(1)
  expect(state.modifier?.id).toBe('gallop')
})

it('rejects a Ready scenario for an already won set', () => {
  expect(() =>
    readyScenario(defaults, {
      game: 'horseRace',
      round: 4,
      set: 1,
      genie: 'Pip',
      previousWinner: 'genie',
      score: { genie: 2, humans: 0 },
      players: { Grant: {}, Pip: {}, Olive: {}, Peaches: {} },
    }),
  ).toThrow(/completed set score/)
})
