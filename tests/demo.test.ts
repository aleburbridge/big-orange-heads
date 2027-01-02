import { games, minigames, showdownIds } from '../src/catalog'
import { expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { DemoTable } from '../src/demo/table'
import { DemoBot } from '../src/demo/bots'
import { setup } from '../src/arcade/chess'
import { scenario, initialDemo, demoMenu } from '../src/demo/scenario'
import { demos } from '../src/demo/definitions'
import { validateGameState } from '../src/gameState'
import { type Snapshot } from '../src/messages'
import { createRace, hz, introTicks } from '../src/arcade/temple/match'
import { templeMove } from '../src/demo/templeBot'
import { createMatch } from '../src/arcade/penguins/match'
import { penguinMove } from '../src/demo/penguinBot'

const preset = (name: string) => initialDemo(defaults, new URLSearchParams({ demo: name }))

it('covers every game in the demo menu and preserves URL presets and initial seats', () => {
  expect(Object.keys(demos).sort()).toEqual(Object.keys(minigames).sort())
  expect(demoMenu.map(({ id }) => id)).toEqual([...showdownIds, 'reign', ...Object.keys(games)])
  for (const { id, title } of demoMenu) {
    expect(title).toBe(id === 'reign' ? 'Full reign' : minigames[id].title)
    const state = scenario(defaults, id)
    const table = new DemoTable({} as HTMLElement, state, () => {})
    expect(table.selected).toBe(state.players[id === 'penguins' ? 1 : 0].id)
    expect(table.botSeats.has(table.selected)).toBe(false)
    expect(table.botSeats.size).toBe(3)
  }
  for (const [id, demo] of Object.entries(demos)) {
    for (const key of Object.keys(demo.presets)) {
      const state = preset(key)
      expect(state.game, key).toBe(id)
      validateGameState(state, games)
    }
  }
  expect(preset('head').phase).toBe('wish')
  expect(preset('omega-arsenal').options.minigames.heartAttack.genieHealth).toBe(8000)
  using draws = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  for (const [key, game] of Object.entries({
    '': 'horseRace',
    unknown: 'horseRace',
    chess: 'asyncChess',
    heart: 'heartAttack',
    omega: 'heartAttack',
    showdown: 'bumperBalls',
    penguins: 'penguins',
    temple: 'templeRun',
    geen: 'geen',
  }))
    expect(preset(key)).toEqual(scenario(defaults, game))
  expect(draws).not.toHaveBeenCalled()
  const opening = preset('reign')
  expect(opening.game).toBe(showdownIds[Math.floor(0.5 * showdownIds.length)])
  expect(opening.options.minigames.asyncChess.durationSeconds).toBe(50)
  expect(draws).toHaveBeenCalledTimes(1)
})

it('routes each private control only to its seat and ignores Ready queued before a seat switch', async () => {
  vi.useFakeTimers()
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  const state = preset('')
  const table = new DemoTable(screen, state, () => {})
  const controls: unknown[] = []
  const link = table.connect((packet) => {
    if (packet.type === 'control') controls.push(packet.data)
  })
  try {
    const input = vi.fn()
    using start = vi.spyOn(games.horseRace, 'start').mockImplementation((round) => {
      input.mockImplementation((id, ticket) => round.send(id, { ...ticket, choices: [] }))
      for (const [i, p] of round.players.entries()) {
        const ticket = { choices: [i + 1] }
        round.send(p.id, ticket)
        ticket.choices[0] = 99
      }
      return { input }
    })
    const ready = { type: 'ready', roundId: table.game.roundId }
    link.send(ready)
    table.select(state.players[1].id)
    await Promise.resolve()
    expect(table.game.ready.size).toBe(0)
    link.send(ready)
    await Promise.resolve()
    expect(start).toHaveBeenCalledTimes(1)
    expect(controls).toEqual([{ choices: [2] }])
    vi.advanceTimersByTime(3100)
    expect(input.mock.calls).toEqual([
      [state.players[0].id, { horse: 1 }],
      [state.players[2].id, { horse: 3 }],
      [state.players[3].id, { horse: 4 }],
    ])
  } finally {
    link.close()
    vi.useRealTimers()
  }
})

it('isolates demo scenarios and preserves the selected seat when changing masks', () => {
  const opening = scenario(defaults, 'reign')
  expect(opening).toMatchObject({ phase: 'showdownReady', genie: '', reign: 0 })
  expect(showdownIds).toContain(opening.game)
  for (const game of showdownIds) {
    const demo = scenario(defaults, game)
    expect(demo).toMatchObject({ game, phase: 'showdownReady', genie: demo.players[0].id, reign: 1 })
  }

  const original = structuredClone(defaults)
  const state = scenario(defaults, 'asyncChess')
  expect(state.game).toBe('asyncChess')
  expect(state.options.minigames.asyncChess.durationSeconds).toBe(50)
  expect(state.players).toHaveLength(4)
  expect(state.options.minigames.horseRace.trackUnits).toBe(defaults.minigames.horseRace.trackUnits)
  const runners = preset('omega-runners')
  expect(runners.players[1].nakama).toBe(runners.players[2].id)
  expect(runners.players[1].wishIds).toContain('chamber')
  const omega = preset('omega-wishes')
  expect(omega.options.minigames.heartAttack.initialEnergy).toBe(100)
  expect(omega.players[0].wishIds).toContain('goo')
  expect(omega.players[1].wishIds).toContain('dash')
  expect(scenario(defaults, 'heartAttack').players.every((p) => !p.wishIds.length)).toBe(true)
  expect(defaults).toEqual(original)

  checkMaskSwap()
})

it('plays team and showdown bots through ordinary phone snapshots and controls', () => {
  checkSnowballFight()
  checkTempleRace()
  checkChessCapture()
})

function checkSnowballFight() {
  for (const count of [4, 8]) {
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
  }
}

function checkTempleRace() {
  for (const [index, roll] of [
    [0, 0.14],
    [1, 0.89],
  ]) {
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
  }
}

function checkChessCapture() {
  for (const piece of ['r', 'q']) {
    const board = setup(2).fill(null)
    board[48] = { piece: 'p' }
    board[36] = { piece }
    board[60] = { piece: 'K' }
    const bot = new DemoBot(1)
    const view = { phase: 'playing', game: 'asyncChess', roundId: 'chess', roundStart: 0 } as Snapshot
    bot.receive(view.roundId, { board, side: 'humans', until: 0 })
    const moves: unknown[] = []
    for (const now of [0, 1000]) bot.tick(view, defaults, now, (input) => moves.push(input))
    expect(moves).toEqual([{ type: 'control', roundId: 'chess', data: { from: 36, to: 60 } }])
  }
}

function checkMaskSwap() {
  const screen = { replaceChildren() {} } as unknown as HTMLElement
  const state = preset('midgame')
  const table = new DemoTable(screen, state, () => {})
  const original = table.connect(() => {})
  try {
    table.select(state.players[1].id)
    const updated = table.withGenieMask('oni')
    expect(updated.selected).toBe(table.selected)
    expect(updated.game).toMatchObject({
      phase: 'ready',
      reign: 1,
      number: 4,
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
      expect(views.at(-1)?.wishes).toHaveLength(3)
      updated.select(state.genie)
      expect(views.at(-1)?.player).toMatchObject({ name: 'Pip', mask: 'oni' })
    } finally {
      link.close()
    }
  } finally {
    original.close()
  }
}
