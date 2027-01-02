import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { hiveSlots } from '../src/arcade/geen/hive'
import { initialDemo } from '../src/demo/scenario'
import { validateProgression } from '../src/progressionRules'
import { Session } from '../src/session'
import { flightMs, type Snapshot } from '../src/messages'
import { twists } from '../src/arcade/geen/wishes'
import type { Field, Frame } from '../src/arcade/geen/types'

let live: Field
const stop = vi.fn()
vi.mock('../src/arcade/geen/render', () => ({
  display: () => ({
    draw: (s: Field) => {
      live = s
    },
    stop,
  }),
}))
vi.mock('../src/arcade/geen/audio', () => ({ soundBank: () => undefined }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function room(size: number, twist = 'classic') {
  const saved = initialDemo(defaults, new URLSearchParams({ demo: 'geen', seats: String(size), twist }))
  saved.players[0] = { ...saved.players[0], mask: 'cat', wishIds: ['tax', 'mines'] }
  saved.players[1] = { ...saved.players[1], mask: 'oni', wishIds: ['rush', 'small'] }
  const [genie] = saved.players
  let now = 0,
    draw: (() => void) | undefined
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    draw = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    draw = undefined
  })
  vi.stubGlobal('document', { createElement: () => ({ remove() {} }) })
  const frames: Record<string, Frame> = {}
  const views: Record<string, Snapshot> = {}
  const session = new Session(saved, {
    screen: { append() {}, replaceChildren() {} } as unknown as HTMLElement,
    games,
    clock: () => now,
    roundScreens: true,
    random: () => 0.2,
    changed() {},
    send(id, packet, delivery) {
      if (packet.type === 'control') {
        const f = packet.data as Frame
        if (f.epoch !== frames[id]?.epoch) expect(delivery).toBe('reliable')
        frames[id] = f
      }
      if (packet.type === 'state') views[id] = packet
    },
  })
  session.start()
  const roundId = session.view().roundId
  const ready = (id: string) => session.input(id, { type: 'ready', roundId })
  const input = (id: string, data: unknown) => session.input(id, { type: 'control', roundId, data })
  const tick = (dt: number) => {
    now += dt
    session.tick()
    draw?.()
  }
  const ids = saved.players.map((p) => p.id)
  ids.forEach(ready)
  tick(flightMs)
  expect(session.view().cue).toEqual({ kind: 'countdown', count: 5 })
  input(genie.id, { epoch: frames[genie.id].epoch, seq: 1, x: 1, y: 0, action: 'dash' })
  tick(4999)
  expect(live.tick).toBe(0)
  tick(1)
  expect(session.view().cue).toBeUndefined()
  return { session, tick, ready, ids, frames, views, input }
}

it('settles each side once with private controls and the right death and team penalties', () => {
  checkWorkerWin()
  checkQueenWin()
})

function checkWorkerWin() {
  for (const { id } of twists) {
    stop.mockClear()
    const { session, frames, ids, input, ready, tick, views } = room(8, id)
    const [genie, worker] = ids
    expect(live.players[0].mask).toBe('cat')
    expect(live.players[1].mask).toBeUndefined()
    expect(live.players[1].size).toBe(0.75)
    expect(frames[worker].self).toBe(1)
    for (const p of frames[worker].players) {
      for (const field of ['wishIds', 'mask', 'name', 'epoch', 'id', 'iq'])
        expect(p).not.toHaveProperty(field)
    }
    const old = frames[genie]
    input(genie, { epoch: old.epoch, seq: 1, x: 1, y: 0 })
    tick(100)
    expect(live.players[0].vx).toBeGreaterThan(0)
    expect(live.players[0].dash).toBe(0)
    session.connections(new Set(ids.slice(1)))
    tick(5000)
    expect(live.tick).toBe(6)
    session.connections(new Set(ids))
    tick(300)
    expect(live.tick).toBe(6)
    ready(genie)
    expect(frames[genie].epoch).toBeGreaterThan(old.epoch)
    input(genie, { epoch: old.epoch, seq: 2, x: 1, y: 0, action: 'dash' })
    tick(200)
    expect(live.players[0].vx).toBe(0)
    expect(live.bombs).toHaveLength(0)
    // Arrange a final delivery through the running game, not the session's finish callback.
    const slots = hiveSlots(live.arena.hive, live.goal)
    live.filled = slots.slice(1).map((_, i) => i + 1)
    Object.assign(live.berries[0], { x: slots[0].x, y: slots[0].y })
    tick(100)
    expect(session.view()).toMatchObject({ hearts: 1, winner: 'humans', cue: { kind: 'result' } })
    expect(frames[worker].winner).toBe('humans')
    tick(5000)
    expect(session.view().cue?.kind).toBe('result')
    tick(100)
    expect(session.view().heartLoss).toBe(true)
    tick(4000)
    expect(session.view().iqRecap).toBeDefined()
    tick(4400)
    tick(flightMs)
    expect(stop).toHaveBeenCalledOnce()
    expect(views[genie].prompt?.items).toHaveLength(5)
    expect(views[worker].prompt?.items).toHaveLength(3)
    const saved = session.checkpoint()
    expect(saved).toMatchObject({ phase: 'wish', hearts: 1, twist: id })
    expect(() => validateProgression(saved, games)).not.toThrow()
    if (saved.phase === 'wish') {
      const offer = saved.offers.find((o) => o.playerId === genie)!
      expect(offer.ids).not.toContain('wings')
      offer.ids[0] = 'wings'
      expect(() => validateProgression(saved, games)).toThrow()
    }
    session.dispose()
    expect(stop).toHaveBeenCalledOnce()
  }
}

function checkQueenWin() {
  const { session, frames, ids, input, tick, views } = room(3)
  const [genie, runner, worker] = ids
  const [queen, ...workers] = live.players
  for (const p of workers) Object.assign(p, { x: queen.x + 0.4, y: queen.y })
  input(genie, { epoch: frames[genie].epoch, seq: 1, x: 1, y: 0, action: 'dash' })
  tick(100)
  expect(session.view()).toMatchObject({ winner: 'genie', cue: { kind: 'result' } })
  expect(frames[runner].winner).toBe('genie')
  expect(workers.map((p) => p.out)).toEqual([420, 420])
  tick(5100)
  expect(session.view().iqRecap?.humans).toMatchObject([
    { id: runner, before: 100, after: 60 },
    { id: worker, before: 100, after: 75 },
  ])
  tick(12200) // Death, first death, then the team deduction and hold.
  tick(flightMs)
  expect(views[runner].player.iq).toBe(60)
  expect(views[worker].player.iq).toBe(75)
  expect(views[genie].player.iq).toBe(100)
  session.dispose()
}

it('isolates the Queen, flight and kick demo builds from fresh games', () => {
  const demo = initialDemo(defaults, new URLSearchParams('demo=geen&seats=3&twist=grounded&builds'))
  expect(() => validateProgression(demo, games)).not.toThrow()
  expect(demo.players[0].wishIds).toEqual(['size', 'orbit', 'fireball', 'charge', 'mines'])
  expect(demo.players[1].wishIds).toEqual(['flight', 'tailwind', 'plummet', 'stamina'])
  expect(demo.players[2].wishIds).toEqual(['punt', 'boot', 'rubber'])
  expect(
    initialDemo(defaults, new URLSearchParams('demo=geen')).players.every((p) => !p.wishIds.length),
  ).toBe(true)
})
