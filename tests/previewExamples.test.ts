import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, minigames, type MinigameId } from '../src/catalog'
import { validateGameState } from '../src/gameState'
import { DemoBot } from '../src/demo/bots'
import { example, exampleCount } from '../src/demo/examples'
import { playPreview, previewMs } from '../src/demo/preview'
import type { Frame as HeartFrame } from '../src/arcade/heart/match'
import type { Frame as PenguinFrame } from '../src/arcade/penguins/match'
import type { Frame as GeenFrame } from '../src/arcade/geen/types'
import type { Frame as TempleFrame } from '../src/arcade/temple/match'
import type { TargetFrame } from '../src/arcade/temple/target'
import type { Frame as ArenaFrame } from '../src/showdown'
import type { ChessState } from '../src/arcade/chess'
import type { Ticket } from '../src/arcade/racePhone'

it('creates three independent Ready examples for every game and twist', () => {
  expect(exampleCount).toBe(3)
  for (const id of Object.keys(minigames)) {
    const expected = structuredClone(defaults)
    if (id === 'horseRace') expected.minigames.horseRace.hurdles = false
    for (const twist of games[id]?.twists ?? [undefined]) {
      const examples = Array.from({ length: exampleCount }, (_, i) => example(defaults, id, twist?.id, i))
      for (const state of examples) {
        validateGameState(state, games)
        expect(state.phase).toBe(twist ? 'ready' : 'showdownReady')
        expect(state.game).toBe(id)
        expect(state.twist).toBe(twist?.id ?? '')
        expect(state.options, id).toEqual(expected)
        expect(state.options).not.toBe(defaults)
      }
      expect(new Set(examples.map((state) => state.players)).size).toBe(exampleCount)
      expect(examples[0].players.every((p) => !p.wishIds.length)).toBe(true)
    }
  }
})

// Run the actual sessions, game clocks and bot packets. Only omit drawing.
vi.mock('../src/arcade/heart/draw', () => ({ renderer: () => ({ draw() {}, stop() {} }) }))
vi.mock('../src/arcade/penguins/view', () => ({ display: () => ({ draw() {}, stop() {} }) }))
vi.mock('../src/arcade/geen/render', () => ({ display: () => ({ draw() {}, stop() {} }) }))
vi.mock('../src/showdown/view', () => ({
  prepareShowdown() {},
  arenaDisplay: () => ({ draw() {}, stop() {} }),
}))
vi.mock('../src/arcade/temple/draw', () => ({ preload() {}, artReady: () => false }))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function watchPreview<T>(screen: HTMLElement, game: string) {
  const receive = DemoBot.prototype.receive
  const packets: T[] = []
  using spy = vi.spyOn(DemoBot.prototype, 'receive').mockImplementation(function (
    this: DemoBot,
    roundId,
    data,
  ) {
    // Chess reuses its board between moves. Record each promotion before a capture can erase it.
    packets.push((game === 'asyncChess' ? structuredClone(data) : data) as T)
    receive.call(this, roundId, data)
  })
  const preview = playPreview(screen, game, games[game]?.twists[0].id, undefined, () => {})
  try {
    return Array.from({ length: exampleCount }, () => {
      vi.advanceTimersByTime(previewMs - 1)
      const frames = packets.splice(0)
      vi.advanceTimersByTime(1)
      return frames
    })
  } finally {
    preview.stop()
  }
}

it('demonstrates the signature moves in every Ready rotation', () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
  vi.stubGlobal('document', {
    createElement: () => ({
      style: { setProperty() {} },
      classList: { toggle() {}, contains: () => false },
      append() {},
      remove() {},
      setAttribute() {},
      removeAttribute() {},
      getContext() {},
      load() {},
    }),
  })
  vi.stubGlobal('requestAnimationFrame', (draw: () => void) => setTimeout(draw, 25))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  const screen = { ownerDocument: document, append() {}, replaceChildren() {} } as unknown as HTMLElement
  const clipsByGame = new Map<string, unknown[][]>()
  for (const game of Object.keys(minigames)) {
    const clips = watchPreview(screen, game)
    for (const packets of clips) expect(packets.length, game).toBeGreaterThan(0)
    expect(vi.getTimerCount(), game).toBe(0)
    clipsByGame.set(game, clips)
  }
  const watch = <T>(game: MinigameId) => clipsByGame.get(game) as T[][]

  const [slam, laser, goo] = watch<HeartFrame>('heartAttack')
  expect(slam.some((f) => f.waves?.length)).toBe(true)
  expect(laser.some((f) => f.action === 'locked')).toBe(true)
  expect(goo.some((f) => f.action === 'goo' && f.ready)).toBe(true)

  const [opening, rook, queen] = watch<ChessState>('asyncChess')
  expect(new Set(opening.map((f) => f.last.join('-'))).size).toBeGreaterThan(3)
  expect(rook.some((f) => f.board.some((p) => p?.piece === 'r'))).toBe(true)
  expect(queen.some((f) => f.board.some((p) => p?.piece === 'q'))).toBe(true)

  for (const frames of watch<Ticket>('horseRace')) {
    const racing = frames.filter((f) => 'distance' in f)
    expect(racing.some((f) => f.distance > 0)).toBe(true)
    for (const f of racing) {
      expect(f).toMatchObject({ nitro: 0, peels: 0, rocket: false, banana: false, slowed: false })
    }
  }

  const clips = watch<GeenFrame>('geen')
  expect(new Set(clips.map(([f]) => f.goal)).size).toBe(exampleCount)
  for (const frames of clips) {
    expect(frames.some((f) => f.score > 0)).toBe(true)
    expect(frames.some((f) => f.players.some((p) => p.dash))).toBe(true)
  }

  const [snow, bomb, burst] = watch<PenguinFrame>('penguins')
  expect(snow.some((f) => f.players.some((p) => p.hit >= 0))).toBe(true)
  expect(bomb.some((f) => f.balls.some((b) => b.weapon === 'bomb'))).toBe(true)
  expect(burst.some((f) => f.balls.some((b) => b.weapon === 'burst'))).toBe(true)

  const [island, metal] = watch<ArenaFrame>('bumperBalls')
  expect(island.at(-1)?.arena.players).not.toEqual(island[0].arena.players)
  expect(metal.some((f) => f.arena.metal.length)).toBe(true)

  const [run, anvil] = watch<TempleFrame | TargetFrame>('templeRun')
  expect(run.some((f) => 'roll' in f && f.roll)).toBe(true)
  const warned = anvil.filter((f): f is TempleFrame => 'anvil' in f && !!f.anvil)
  expect(warned.length).toBeGreaterThan(1)
  expect(warned[0].anvil?.lane).toBeOneOf([-1, 0, 1])
  expect(warned[1].anvil).toEqual(warned[0].anvil)
  expect(warned[1].tick).toEqual(warned[0].tick)
})
