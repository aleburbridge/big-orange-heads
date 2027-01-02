import { expect, it } from 'vitest'
import { games } from '../src/catalog'
import { frame, phoneFrames } from '../src/arcade/geen/frame'
import { accept, land, motion, run, travel } from '../src/arcade/geen/motion'
import {
  across,
  berryRadius,
  clear,
  clearBall,
  halfHeight,
  halfWidth,
  hz,
  supported,
} from '../src/arcade/geen/physics'
import { build, respawnSeconds, twistRules } from '../src/arcade/geen/wishes'
import { geenBot } from '../src/demo/geen'
import { match, play } from './geen-play'
import defaults from '../spec/big-orange-heads-options.json'

const sizes = [3, 4, 5, 6, 7, 8]
it('scales arena goals and respawn cues with seat count and keeps every ledge reachable', () => {
  const maps = sizes.map((seats) => match(seats, 0, 'classic').state)
  const goals = defaults.minigames.geen.berryGoals
  expect(goals).toEqual([5, 8, 12, 15, 18, 20])
  expect(new Set(maps.map((m) => m.arena.name)).size).toBe(sizes.length)
  for (const [i, state] of maps.entries()) {
    const { arena } = state
    const seats = sizes[i]
    const seconds = [7, 11.6, 16.2, 20.8, 25.4, 30][i]
    expect(respawnSeconds(seats)).toBe(seconds)
    expect(games.geen.readyCue!(defaults, seats)).toBe(
      goals[i] + ' berries · Workers respawn in ' + seconds + 's',
    )
    const oldArea = ((1920 / 44 - 2 * (8 - seats)) ** 2 * 9) / 16
    expect((arena.width * arena.height) / oldArea).toBeCloseTo([1, 0.94, 0.88, 0.82, 0.76, 0.7][i], 8)
    expect(arena.width).toBeGreaterThan(maps[i - 1]?.arena.width ?? 0)
    expect(arena.height).toBeGreaterThan(maps[i - 1]?.arena.height ?? 0)
    expect(arena.workers).toHaveLength(sizes[i] - 1)
    expect(arena.height).toBeCloseTo((arena.width * 9) / 16)
    for (const { x, y, w, h } of arena.platforms) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + w).toBeLessThanOrEqual(arena.width)
      expect(y + h).toBeLessThanOrEqual(arena.height)
    }
    for (const p of state.players) {
      expect(clear(arena, p, halfWidth(p), halfHeight(p))).toBe(true)
      if (!p.genie) expect(supported(arena, p, halfWidth(p), halfHeight(p))).toBe(true)
    }
    expect(state.goal).toBe(goals[i])
    expect(arena.berries.length).toBeGreaterThan(goals[i])
    for (const b of arena.berries) {
      expect(clearBall(arena, b, berryRadius)).toBe(true)
      expect(supported(arena, b, 0, berryRadius)).toBe(true)
    }

    // Loose berries can land on any ledge, even in Heavy Air.
    const p = state.players[1]
    for (const twist of ['classic', 'heavy']) {
      const { gravity } = twistRules(twist)
      for (const from of arena.platforms)
        for (const to of arena.platforms) {
          if (from === to) continue
          const bot = geenBot()
          Object.assign(p, {
            x: from.x + from.w / 2,
            y: from.y - halfHeight(p),
            grounded: true,
            vx: 0,
            vy: 0,
          })
          const worker = motion(p, p, build(false, []))
          const target = { x: to.x + to.w / 2, y: to.y - berryRadius, vx: 0, vy: 0 }
          state.berries = [target]
          let reached = false
          for (let tick = 0; tick < 16 * hz; tick++) {
            if (tick % 6 === 0) accept(worker, bot(frame(state, p, twist), tick / 6))
            run(worker, gravity)
            travel(worker, arena, 1 / hz)
            land(worker, arena)
            if (
              p.grounded &&
              Math.abs(p.y + halfHeight(p) - to.y) < 0.01 &&
              Math.abs(across(p.x - target.x, arena.width)) < 0.45
            ) {
              reached = true
              break
            }
          }
          const route = arena.platforms.indexOf(from) + ' → ' + arena.platforms.indexOf(to)
          expect(reached, seats + ' seats, ' + twist + ' ' + route).toBe(true)
        }
    }
  }
})

it('settles each map through phone packets and keeps both roles playable', () => {
  for (const seats of sizes) {
    checkWorkerRoutes(seats)
    checkQueenRoutes(seats)
    for (const twist of ['classic', 'grounded']) {
      const result = play(seats, 1, twist)
      expect(result.winner, twist + ' with ' + seats + ' seats').toBeDefined()
      expect(result.jumps).toBeGreaterThan(0)
      expect(result.dashes).toBeGreaterThan(0)
      if (result.winner === 'humans') {
        expect(result.throws).toBeGreaterThan(0)
        expect(result.score).toBeGreaterThanOrEqual(result.goal)
      } else {
        expect(result.kills).toBeGreaterThanOrEqual(seats - 1)
      }
    }
  }
})

function checkWorkerRoutes(seats: number) {
  // Rotate the input delay across maps instead of replaying each game three times.
  const phase = [0, 2, 5][seats % 3]
  for (const dash of [false, true]) {
    const twist = dash ? 'bombs' : 'classic'
    const game = match(seats, 0, twist)
    const { state } = game
    const [queen, ...workers] = state.players
    const initial = phoneFrames(state, twist)
    const bots = workers.map((p) => ({ p, view: initial(p), turn: geenBot(), step: 0 }))
    if (dash) game.input(queen.id, { epoch: queen.epoch, seq: 1, x: 1, y: 0, action: 'dash' })
    for (let tick = 0; tick < 30 * hz && !state.winner; tick++) {
      if (dash && tick === 8) game.input(queen.id, { epoch: queen.epoch, seq: 2, x: 0, y: 0 })
      const broadcast = tick % (hz / 20) === 0 ? phoneFrames(state, twist) : undefined
      for (const b of bots) {
        if (broadcast) b.view = broadcast(b.p)
        else if (b.view.epoch !== b.p.epoch) b.view = frame(state, b.p, twist)
        const start = 12 + phase + 3 * b.p.index
        if (tick < start || (tick - start) % 6 !== 0) continue
        const input = b.turn(b.view, b.step++)
        if (input) game.input(b.p.id, input)
      }
      game.step()
    }
    expect(state.winner, seats + ' seats, ' + twist).toBe('humans')
    expect(state.score).toBeGreaterThanOrEqual(state.goal)
  }
}

function checkQueenRoutes(seats: number) {
  for (let index = 1; index < seats; index++) {
    const game = match(seats, 0, 'grounded')
    const { state } = game
    const [queen, ...workers] = state.players
    const target = state.players[index]
    for (const worker of workers) if (worker !== target) worker.protection = 20 * hz
    const bot = geenBot()
    for (let tick = 0; tick < 15 * hz && !target.out; tick++) {
      if (tick % 6 === 0) game.input(queen.id, bot(frame(state, queen, 'grounded'), tick / 6))
      game.step()
    }
    expect(target.out, seats + ' seats, spawn ' + index).toBeGreaterThan(0)
  }
}
