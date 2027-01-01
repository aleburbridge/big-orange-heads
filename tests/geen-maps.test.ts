import { expect, it } from 'vitest'
import { arenaFor } from '../src/arcade/geen/maps'
import { frame } from '../src/arcade/geen/frame'
import { accept, land, motion, run, travel } from '../src/arcade/geen/motion'
import { across, berryRadius, clearBall, halfHeight, hz, supported } from '../src/arcade/geen/physics'
import { build, twistRules } from '../src/arcade/geen/wishes'
import { geenBot } from '../src/demo/geen'
import { match, play } from './geen-play'
import defaults from '../spec/big-orange-heads-options.json'

const sizes = [3, 4, 5, 6, 7, 8]
it('grows the arena and hive target with every seat and starts with spare berries', () => {
  const maps = sizes.map(arenaFor)
  const goals = defaults.minigames.geen.berryGoals
  expect(goals).toEqual([5, 8, 12, 15, 18, 20])
  expect(new Set(maps.map((m) => m.name)).size).toBe(sizes.length)
  maps.forEach((arena, i) => {
    expect(arena.width).toBeGreaterThan(maps[i - 1]?.width ?? 0)
    expect(arena.height).toBeGreaterThan(maps[i - 1]?.height ?? 0)
    expect(arena.workers).toHaveLength(sizes[i] - 1)
    expect(match(sizes[i], 0, 'classic').state.goal).toBe(goals[i])
    expect(arena.berries.length).toBeGreaterThan(goals[i])
    for (const b of arena.berries) {
      expect(clearBall(arena, b, berryRadius)).toBe(true)
      expect(supported(arena, b, 0, berryRadius)).toBe(true)
    }
  })
})

// A loose berry can be kicked or blown onto any platform. Isolate one Worker
// and verify it can actually run and jump from every ledge to every other ledge.
it.each(sizes)('connects every pair of platforms for %i seats, including in Heavy Air', (seats) => {
  const { state } = match(seats, 0, 'classic')
  const { arena } = state
  const p = state.players[1]
  for (const twist of ['classic', 'heavy']) {
    const { gravity } = twistRules(twist)
    for (const from of arena.platforms)
      for (const to of arena.platforms) {
        if (from === to) continue
        const bot = geenBot()
        Object.assign(p, { x: from.x + from.w / 2, y: from.y - halfHeight(p), grounded: true, vx: 0, vy: 0 })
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
        expect(
          reached,
          twist + ' ' + arena.platforms.indexOf(from) + ' → ' + arena.platforms.indexOf(to),
        ).toBe(true)
      }
  }
})

it.each(sizes)('settles a round with %i seats using only phone frames and input packets', (seats) => {
  const result = play(seats, 1)
  expect(result.winner).toBeDefined()
  expect(result.jumps).toBeGreaterThan(0)
  expect(result.dashes).toBeGreaterThan(0)
  if (result.winner === 'humans') {
    expect(result.throws).toBeGreaterThan(0)
    expect(result.score).toBeGreaterThanOrEqual(result.goal)
  } else {
    expect(result.kills).toBeGreaterThanOrEqual(seats - 1)
  }
})

it.each(sizes)('lets %i seats finish against an idle Queen even between frame updates', (seats) => {
  for (const dash of [false, true])
    for (const phase of [0, 2, 5]) {
      const twist = dash ? 'bombs' : 'classic'
      const game = match(seats, 0, twist)
      const { state } = game
      const [queen, ...workers] = state.players
      const bots = workers.map((p) => ({ p, view: frame(state, p, twist), turn: geenBot(), step: 0 }))
      if (dash) game.input(queen.id, { epoch: queen.epoch, seq: 1, x: 1, y: 0, action: 'dash' })
      for (let tick = 0; tick < 30 * hz && !state.winner; tick++) {
        if (dash && tick === 8) game.input(queen.id, { epoch: queen.epoch, seq: 2, x: 0, y: 0 })
        for (const b of bots) {
          if (tick % (hz / 20) === 0 || b.view.epoch !== b.p.epoch) b.view = frame(state, b.p, twist)
          const start = 12 + phase + 3 * b.p.index
          if (tick < start || (tick - start) % 6 !== 0) continue
          const input = b.turn(b.view, b.step++)
          if (input) game.input(b.p.id, input)
        }
        game.step()
      }
      expect(state.winner).toBe('humans')
      expect(state.score).toBeGreaterThanOrEqual(state.goal)
    }
})

it('jumps to a ledge in Grounded and takes a horizontal shot from midair', () => {
  const game = match(3, 0, 'grounded')
  const { state } = game
  const [queen, target, other] = state.players
  const [floor, ledge] = state.arena.platforms
  Object.assign(queen, { x: ledge.x + ledge.w + 2.8, y: floor.y - halfHeight(queen), grounded: true })
  Object.assign(target, { x: ledge.x + ledge.w - 1, y: ledge.y - halfHeight(target) })
  other.protection = 60
  const bot = geenBot()
  const jump = bot(frame(state, queen, 'grounded'), 0)
  expect(jump).toMatchObject({ x: -1, y: 0, action: 'jump', jumpHeld: true })
  game.input(queen.id, jump)
  for (let i = 0; i < 6; i++) game.step()
  expect(queen.grounded).toBe(false)
  const dash = bot(frame(state, queen, 'grounded'), 1)
  expect(dash).toMatchObject({ x: -1, y: 0, action: 'dash' })
  game.input(queen.id, dash)
  game.step()
  expect(queen.dash).toBeGreaterThan(0)
  expect(queen.dashY).toBe(0)
})

it.each(sizes)('completes a Grounded game with %i seats using the public phone view', (seats) => {
  const result = play(seats, 1, 'grounded')
  expect(result.winner).toBeDefined()
  expect(result.dashes).toBeGreaterThan(0)
})

it.each(sizes)('reaches each Worker spawn with a Grounded Queen at %i seats', (seats) => {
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
    expect(target.out).toBeGreaterThan(0)
  }
})
