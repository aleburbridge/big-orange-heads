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
  expect(new Set(maps.map((m) => m.name)).size).toBe(sizes.length)
  maps.forEach((arena, i) => {
    expect(arena.width).toBeGreaterThan(maps[i - 1]?.width ?? 0)
    expect(arena.height).toBeGreaterThan(maps[i - 1]?.height ?? 0)
    expect(arena.workers).toHaveLength(sizes[i] - 1)
    expect(goals[i]).toBeGreaterThan(goals[i - 1] ?? 0)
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
          if (tick % 6 === 0) accept(worker, bot(frame(state, p), tick / 6))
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

it.each([3, 8])('lets %i seats finish against an idle Queen even between frame updates', (seats) => {
  for (const dash of [false, true])
    for (const phase of [0, 2, 5]) {
      const game = match(seats, 0, dash ? 'bombs' : 'classic')
      const { state } = game
      const [queen, ...workers] = state.players
      const bots = workers.map((p) => ({ p, view: frame(state, p), turn: geenBot(), step: 0 }))
      if (dash) game.input(queen.id, { epoch: queen.epoch, seq: 1, x: 1, y: 0, action: 'dash' })
      for (let tick = 0; tick < 30 * hz && !state.winner; tick++) {
        if (dash && tick === 8) game.input(queen.id, { epoch: queen.epoch, seq: 2, x: 0, y: 0 })
        for (const b of bots) {
          if (tick % 6 === 0 || b.view.epoch !== b.p.epoch) b.view = frame(state, b.p)
          const start = 12 + phase + 3 * b.p.index
          if (tick < start || (tick - start) % 6 !== 0) continue
          const input = b.turn(b.view, b.step++)
          if (input) game.input(b.p.id, input)
        }
        game.step()
      }
      expect(state.winner).toBe('humans')
    }
})
