import { expect, it } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { DemoTable } from '../src/demo/table'
import { DemoBot } from '../src/demo/bots'
import { setup } from '../src/arcade/chess'
import { scenario, omegaWishes, omegaRunners } from '../src/demo/scenario'
import { midgame } from '../src/demo/midgame'
import { type Snapshot } from '../src/messages'
import { createRace, hz, introTicks } from '../src/arcade/temple/match'
import { templeMove } from '../src/demo/templeBot'
import { createMatch } from '../src/arcade/penguins/match'
import { penguinMove } from '../src/demo/penguinBot'

it('starts a full demo with everyone competing and keeps an outgoing Genie in direct showdown demos', () => {
  const opening = scenario(defaults, 'reign')
  expect(opening).toMatchObject({ phase: 'showdownReady', genie: '', reign: 0 })
  expect(['bumperBalls', 'templeRun']).toContain(opening.game)
  for (const game of ['bumperBalls', 'templeRun']) {
    const demo = scenario(defaults, game)
    expect(demo).toMatchObject({ game, phase: 'showdownReady', genie: demo.players[0].id, reign: 1 })
  }
})

it('plays a snowball fight using only phone controls', () => {
  for (const count of [4, 8]) {
    const roster = Array.from({ length: count }, (_, i) => ({ name: 'Seat ' + i, id: '' + i }))
    const state = scenario(defaults, 'penguins', roster)
    expect(state.genie).toBe(roster[0].id)
    const game = createMatch({
      players: state.players,
      genieId: state.genie,
      twist: state.twist,
      adjustIq() {},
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
})

it('steers Temple Run bots to the fish using only phone snapshots', () => {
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
})

it('uses a shared black rook or queen to take the king before promoting a pawn', () => {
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
})

it('keeps scenario tuning local to a fresh match', () => {
  const original = structuredClone(defaults)
  const state = scenario(defaults, 'asyncChess')
  expect(state.game).toBe('asyncChess')
  expect(state.options.minigames.asyncChess.durationSeconds).toBe(50)
  expect(state.players).toHaveLength(4)
  expect(state.options.minigames.horseRace.trackUnits).toBe(defaults.minigames.horseRace.trackUnits)
  const runners = omegaRunners(defaults)
  expect(runners.players[1].nakama).toBe(runners.players[2].id)
  expect(runners.players[1].wishIds).toContain('chamber')
  const omega = omegaWishes(defaults)
  expect(omega.options.minigames.heartAttack.initialEnergy).toBe(100)
  expect(omega.players[0].wishIds).toContain('goo')
  expect(omega.players[1].wishIds).toContain('dash')
  expect(scenario(defaults, 'heartAttack').players.every((p) => !p.wishIds.length)).toBe(true)
  expect(defaults).toEqual(original)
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
})
