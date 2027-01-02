import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { initialDemo } from '../src/demo/scenario'
import { flightMs } from '../src/messages'
import { spawnHeight, spawnMs } from '../src/showdown/intro'
import { Session } from '../src/session'
import { type Frame } from '../src/showdown'
import { arenaDisplay, prepareShowdown } from '../src/showdown/view'

const draw = vi.fn((): boolean => {
  throw Error('failed frame')
})
const dispose = vi.fn()
const loadModels = vi.fn(async (signal: AbortSignal) => ({ signal }))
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
  return {
    canvas: { width: 1000, height: 1000 },
    resetTransform() {},
    clearRect() {},
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D
}

it('releases unused Ready models, retries failed preloads and hands each loaded island to one display', async () => {
  const pen = context()
  const leave = prepareShowdown()
  await vi.dynamicImportSettled()
  leave()
  expect(loadModels.mock.calls[0][0].aborted).toBe(true)

  loadModels.mockRejectedValueOnce(Error('offline'))
  prepareShowdown()
  await vi.dynamicImportSettled()
  const cancel = prepareShowdown()
  await vi.dynamicImportSettled()
  const host = arenaDisplay(pen)
  cancel()
  const phone = arenaDisplay(context(), 'pip')
  await vi.dynamicImportSettled()
  expect(loadModels).toHaveBeenCalledTimes(4)
  const hostSignal = loadModels.mock.calls[2][0]
  const phoneSignal = loadModels.mock.calls[3][0]
  expect(hostSignal.aborted).toBe(false)
  host.stop()
  expect(hostSignal.aborted).toBe(true)
  expect(phoneSignal.aborted).toBe(false)
  phone.stop()
  expect(phoneSignal.aborted).toBe(true)
})

it('stops aiming and releases unavailable, failed or late islands', async () => {
  await checkNoWebGL()
  await checkLateIsland()
  await checkDrawFailure()
})

async function checkDrawFailure() {
  const pen = context()
  const display = arenaDisplay(pen, 'pip')
  const arena = { players: [], metal: [], falls: [], radius: 1, winner: undefined }
  draw.mockReturnValueOnce(true)
  display.draw(arena, 0, 1)
  display.draw(arena, 0.5, 1)
  expect(display.target(0.5, 0.5)).toBeUndefined()
  await vi.dynamicImportSettled()
  expect(draw).toHaveBeenCalledExactlyOnceWith(pen, arena, 0.5, 1)
  expect(display.target(0.5, 0.5)).toEqual({ x: 1, y: 1 })
  dispose.mockImplementationOnce(() => {
    throw Error('context lost')
  })
  display.draw(arena, 1, 1)
  display.draw(arena, 2, 1)
  expect(display.target(0.5, 0.5)).toBeUndefined()
  expect(pen.fillText).toHaveBeenLastCalledWith('3D arena unavailable', 500, 500, 900)
  display.stop()
  expect(draw).toHaveBeenCalledTimes(2)
  expect(dispose).toHaveBeenCalledOnce()
}

it('keeps countdown and final rescue timing independent of rendering success', async () => {
  await checkCountdown()
  vi.clearAllMocks()
  await checkSettlement()
  await checkRescue()
})

async function checkRescue() {
  const pen = context()
  const display = arenaDisplay(pen)
  await vi.dynamicImportSettled()
  const arena = { players: [], metal: [], falls: [], radius: 0.4, winner: 'pip' }
  let now = 0
  using clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const request = vi.fn((_frame: () => void) => 1)
  vi.stubGlobal('requestAnimationFrame', request)
  draw.mockReturnValueOnce(true).mockReturnValueOnce(true).mockReturnValueOnce(false)
  display.draw(arena, 10, 1)
  now = 500
  request.mock.calls[0][0]()
  expect(draw).toHaveBeenLastCalledWith(pen, arena, 10.5, 1)
  now = 4000
  request.mock.calls[1][0]()
  expect(draw).toHaveBeenLastCalledWith(pen, arena, 14, 1)
  expect(request).toHaveBeenCalledTimes(2)
  display.stop()
}

async function checkNoWebGL() {
  const pen = context()
  vi.stubGlobal('WebGL2RenderingContext', undefined)
  const display = arenaDisplay(pen, 'pip')
  await vi.dynamicImportSettled()
  expect(loadModels).not.toHaveBeenCalled()
  expect(pen.canvas.ariaDescription).toBe('3D arena unavailable')
  expect(pen.fillText).toHaveBeenLastCalledWith('3D arena unavailable', 500, 500, 900)
  expect(display.target(0.5, 0.5)).toBeUndefined()
  display.stop()
}

async function checkLateIsland() {
  const display = arenaDisplay(context())
  display.stop()
  await vi.dynamicImportSettled()
  expect(createIsland).not.toHaveBeenCalled()
}

function startIsland(roundScreens = false) {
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
  const state = initialDemo(defaults, new URLSearchParams('demo=showdown'))
  Object.assign(state.players[1], { iq: 0, hasOrangeHead: true, mask: 'oni' })
  const frames: Frame[] = []
  const game = new Session(state, {
    screen,
    games,
    roundScreens,
    random: () => 0.5,
    clock: () => now,
    changed() {},
    send(id, packet, delivery) {
      if (id === state.genie && packet.type === 'control') {
        const frame = packet.data as Frame
        if (frame.time >= -5 && frame.time <= 0) expect(delivery).toBe('reliable')
        frames.push(frame)
      }
    },
  })
  const portraits = new Map(game.checkpoint().players.map((p) => [p.id, p.face]))
  const visible = new Map(game.view().players.map((p) => [p.id, p.face]))
  expect(visible.get(state.players[1].id)).toBe('human-orange')
  const roundId = game.view().roundId
  function advance(ms: number) {
    now += ms
    game.tick()
    const frame = next
    next = undefined
    frame?.()
  }
  game.start()
  for (const p of state.players) game.input(p.id, { type: 'ready', roundId })
  return {
    game,
    state,
    frames,
    roundId,
    advance,
    portraits,
    visible,
    get next() {
      return next
    },
  }
}

async function checkCountdown() {
  const { game, state, frames, roundId, advance } = startIsland(true)
  await vi.dynamicImportSettled()
  const first = frames[0]
  advance(flightMs)
  expect(game.view().cue?.kind).toBe('intro')
  advance(600)
  const time = frames.at(-1)!.time
  for (const reduced of [false, true]) {
    expect(spawnHeight(time, 0, 8, reduced)).toBeDefined()
    expect(spawnHeight(time, 7, 8, reduced)).toBeUndefined()
  }
  const ids = state.players.map((p) => p.id)
  game.connections(new Set(ids.slice(1)))
  advance(9000)
  game.connections(new Set(ids))
  game.input(ids[0], { type: 'ready', roundId })
  expect(frames.at(-1)!.time).toBe(time)
  advance(spawnMs - 601)
  expect(game.view().cue?.kind).toBe('intro')
  expect(spawnHeight(frames.at(-1)!.time, 7, 8, false)).toBe(0)
  for (let count = 5; count > 0; count--) {
    advance(count === 5 ? 1 : 1000)
    expect(game.view().cue).toEqual({ kind: 'countdown', count })
    expect(frames.at(-1)).toMatchObject({ time: -count, arena: first.arena, cooldown: 8 })
  }
  advance(999)
  expect(game.view().now()).toBe(0)
  advance(1)
  expect(game.view().cue).toBeUndefined()
  expect(frames.at(-1)!.time).toBe(0)
  advance(100)
  expect(frames.at(-1)!.arena.radius).toBeLessThan(1)
  game.dispose()
}

async function checkSettlement() {
  const island = startIsland()
  const { game, state, frames, roundId, advance, portraits, visible } = island
  await vi.dynamicImportSettled()
  const control = (seq: number, kind: string, x: number) =>
    game.input(state.genie, { type: 'control', roundId, data: { kind, x, y: 0, epoch: 0, seq } })
  control(1, 'target', 0)
  advance(200)
  expect(frames.at(-1)?.arena.players.find((p) => p.id === state.players[1].id)?.face).toBe('human-orange')
  expect(frames.at(-1)?.arena.metal).toHaveLength(0)
  advance(8100)
  expect(frames.at(-1)?.cooldown).toBe(0)
  control(3, 'target', 0)
  advance(100)
  expect(frames.at(-1)?.cooldown).toBeGreaterThan(7)
  expect(frames.at(-1)?.arena.metal).toHaveLength(1)
  advance(45000)
  const saved = game.checkpoint()
  expect(saved.phase).toBe('handoff')
  expect(saved).toMatchObject({ hearts: 2, game: '', twist: '', number: 1, reign: 2 })
  expect(saved.genie).not.toBe(state.genie)
  expect(game.view().incomingFace).toBe(visible.get(saved.genie))
  for (const p of saved.players) {
    if (p.id === saved.genie) continue
    expect(p.face).toBe(portraits.get(p.id === state.genie ? saved.genie : p.id))
    expect(p.face).not.toBe('human-orange')
  }
  expect(saved.players[1].mask).toBe('oni')
  for (const player of saved.players) {
    const gain = player.id === saved.genie ? 10 : 0
    const before = state.players.find((p) => p.id === player.id)!
    expect(player).toMatchObject({
      iq: 100,
      genieousness: before.genieousness + gain,
      hasOrangeHead: false,
      wishIds: [],
    })
  }
  advance(3600)
  expect(game.checkpoint()).toMatchObject({ phase: 'game', offers: [{ playerId: saved.genie }] })
  expect(island.next).toBeUndefined()
  expect(draw).toHaveBeenCalledOnce()
  expect(dispose).toHaveBeenCalledOnce()
  game.dispose()
}
