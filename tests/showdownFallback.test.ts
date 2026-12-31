import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { showdownScenario } from '../src/demo/scenario'
import { Session } from '../src/session'
import { prepareShowdown, type Frame } from '../src/showdown'
import { arenaDisplay } from '../src/showdown/view'

const draw = vi.fn((): boolean => {
  throw Error('failed frame')
})
const dispose = vi.fn()
const loadModels = vi.fn(async () => ({}))
const createIsland = vi.fn(() => ({ draw, dispose, target: () => ({ x: 1, y: 1 }) }))
vi.mock('../src/showdown/island', () => ({ loadModels, createIsland }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

function context() {
  vi.stubGlobal('WebGL2RenderingContext', class {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  return new Proxy(
    { canvas: { width: 1000, height: 1000 }, clearRect: vi.fn() },
    {
      get: (obj, key) => Reflect.get(obj, key) ?? (() => {}),
    },
  ) as unknown as CanvasRenderingContext2D
}

it('prepares the showdown at Ready without creating a renderer', async () => {
  context()
  prepareShowdown()
  await vi.dynamicImportSettled()
  expect(loadModels).toHaveBeenCalledOnce()
  expect(createIsland).not.toHaveBeenCalled()
})

it('switches painting and targeting together and retires a broken renderer once', async () => {
  const pen = context()
  const display = arenaDisplay(pen, 'pip')
  await vi.dynamicImportSettled()
  const arena = { players: [], metal: [], radius: 1, winner: undefined }
  draw.mockReturnValueOnce(true)
  display.draw(arena, 0, 1)
  expect(display.target(0.5, 0.5)).toEqual({ x: 1, y: 1 })
  dispose.mockImplementationOnce(() => {
    throw Error('context lost')
  })
  display.draw(arena, 1, 1)
  display.draw(arena, 2, 1)
  expect(display.target(0.5, 0.5)).toEqual({ x: 0, y: 0 })
  expect(pen.clearRect).toHaveBeenCalledTimes(2)
  display.stop()
  expect(draw).toHaveBeenCalledTimes(2)
  expect(dispose).toHaveBeenCalledOnce()
})

it('keeps sending frames and settles a real showdown after a draw failure', async () => {
  const pen = context()
  const screen = {
    ownerDocument: { createElement: () => ({ getContext: () => pen, setAttribute() {}, remove() {} }) },
    append() {},
    replaceChildren() {},
  } as unknown as HTMLElement
  let now = 0,
    next: (() => void) | undefined
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    next = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = undefined
  })
  const state = showdownScenario(defaults)
  const frames: Frame[] = []
  const game = new Session(state, {
    screen,
    games,
    random: () => 0.5,
    clock: () => now,
    changed() {},
    send(id, packet) {
      if (id === state.genie && packet.type === 'control') frames.push(packet.data as Frame)
    },
  })
  const roundId = game.view().roundId
  function advance(ms: number) {
    now += ms
    const frame = next
    next = undefined
    frame!()
  }
  game.start()
  for (const p of state.players) game.input(p.id, { type: 'ready', roundId })
  await vi.dynamicImportSettled()
  const control = (seq: number, kind: string, x: number) =>
    game.input(state.genie, { type: 'control', roundId, data: { kind, x, y: 0, epoch: 0, seq } })
  // With fixed rolls these drops earn one token and one gold prize.
  control(1, 'drop', 0.12)
  control(2, 'drop', 0.01)
  advance(8100)
  expect(frames.at(-1)?.board?.tokens).toBe(1)
  control(3, 'target', 0)
  advance(100)
  expect(frames.at(-1)?.board?.tokens).toBe(0)
  expect(frames.at(-1)?.arena.metal).toHaveLength(1)
  advance(45000)
  const saved = game.checkpoint()
  expect(saved.phase).toBe('handoff')
  expect(saved.players[0].stats.gold).toBe(state.players[0].stats.gold + 25)
  expect(next).toBeUndefined()
  expect(draw).toHaveBeenCalledOnce()
  expect(dispose).toHaveBeenCalledOnce()
  game.dispose()
})
