import { iqRecapMs } from '../src/iqRecap'
import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games, validateOptions } from '../src/catalog'
import { geenScenario, scenario } from '../src/demo/scenario'
import { canTake } from '../src/wishes'
import { validateProgression } from '../src/progressionRules'
import { Session } from '../src/session'
import { flightMs, type Snapshot } from '../src/messages'
import { build, respawnSeconds, twists } from '../src/arcade/geen/wishes'
import type { Field, Frame } from '../src/arcade/geen/types'
import type { Side } from '../src/types'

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

it('validates a growing berry goal within the supply on each map', () => {
  for (const goals of [
    [],
    [1, 2, 3, 4, 5],
    [0, 1, 2, 3, 4, 5],
    [1, 1, 2, 3, 4, 5],
    [1, 2, 3, 4.1, 5, 6],
    [1, 2, 3, 4, 5, 25],
  ]) {
    const bad = structuredClone(defaults)
    bad.minigames.geen.berryGoals = goals
    expect(() => validateOptions(bad)).toThrow('geen.berryGoals')
  }
  const { geen } = games
  for (const [i, n] of [5, 8, 11, 14, 17, 20].entries()) {
    expect(respawnSeconds(i + 3)).toBe(n)
    expect(geen.readyCue!(defaults, i + 3)).toBe(
      defaults.minigames.geen.berryGoals[i] + ' berries · Workers respawn in ' + n + 's',
    )
  }
  expect(games.penguins.readyCue!(defaults, 3)).toEqual(games.penguins.readyCue!(defaults, 8))
  expect(games.heartAttack.readyCue!(defaults, 8)).toContain('HP')
  expect(games.asyncChess.readyCue!(defaults, 8)).toContain('Black')
})

it('combines personal builds, keeps size at half and offers Double Dash only once', () => {
  const runner = build(false, [
    'sprint',
    'small',
    'small',
    'small',
    'rush',
    'rush',
    'pitch',
    'bullseye',
    'impact',
    'spring',
  ])
  expect(runner).toMatchObject({
    size: 0.5,
    deathCost: 10,
    hitIq: 5,
    power: 1.4,
    jump: 1.12,
    throwSpeed: 1.25,
  })
  expect(runner.speed).toBeCloseTo(2.3)
  expect(build(true, ['wings', 'swift', 'armor', 'quick', 'mines', 'mines', 'reach', 'tax'])).toMatchObject({
    flight: 1.25,
    distance: 2,
    resistance: 0.75,
    cooldown: 0.8,
    bombs: 2,
    speed: 1.2,
  })
  expect(games.geen.wishes('genie').find((w) => w.id === 'reach')?.unique).toBe(true)
  for (const side of ['humans', 'genie'] as Side[]) {
    const list = games.geen.wishes(side)
    expect(list.filter((w) => !w.unique).length).toBeGreaterThanOrEqual(5)
    expect(
      build(
        side === 'genie',
        games.geen.wishes(side === 'genie' ? 'humans' : 'genie').map((w) => w.id),
      ),
    ).toEqual(build(side === 'genie', []))
  }
})

function room(size: number, twist = 'classic') {
  const saved = geenScenario(defaults, new URLSearchParams({ seats: String(size), twist }))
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

it.each(twists)('keeps private controls, paused movement and once-only scoring for $name', ({ id }) => {
  const { session, frames, ids, input, ready, tick, views } = room(8, id)
  const [genie, worker] = ids
  expect(live.players[0].mask).toBe('cat')
  expect(live.players[1].mask).toBeUndefined()
  expect(live.players[1].size).toBe(0.75)
  expect(frames[worker].self).toBe(1)
  for (const p of frames[worker].players) {
    for (const field of ['wishIds', 'mask', 'name', 'epoch', 'id', 'iq']) expect(p).not.toHaveProperty(field)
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
  live.score = live.goal - 1
  Object.assign(live.berries[0], { x: live.arena.hive.x + 1, y: live.arena.hive.y + 1 })
  tick(100)
  expect(session.view()).toMatchObject({ hearts: 2, winner: 'humans', cue: { kind: 'result' } })
  expect(frames[worker].winner).toBe('humans')
  tick(5000)
  expect(session.view().cue?.kind).toBe('result')
  tick(100)
  expect(session.view().iqRecap).toBeDefined()
  tick(iqRecapMs(0))
  tick(flightMs)
  expect(stop).toHaveBeenCalledOnce()
  expect(views[genie].prompt?.items).toHaveLength(5)
  expect(views[worker].prompt?.items).toHaveLength(3)
  const saved = session.checkpoint()
  expect(saved).toMatchObject({ phase: 'wish', hearts: 2, twist: id })
  expect(() => validateProgression(saved, games)).not.toThrow()
  if (id === 'grounded' && saved.phase === 'wish') {
    const offer = saved.offers.find((o) => o.playerId === genie)!
    expect(offer.ids).not.toContain('wings')
    offer.ids[0] = 'wings'
    expect(() => validateProgression(saved, games)).toThrow()
  }
  session.dispose()
  expect(stop).toHaveBeenCalledOnce()
})

it('charges Sugar Rush on death and Honey Tax on the wipe, each once', () => {
  const { session, frames, ids, input, tick, views } = room(3)
  const [genie, runner, worker] = ids
  const [queen, ...workers] = live.players
  for (const p of workers) Object.assign(p, { x: queen.x + 0.4, y: queen.y })
  input(genie, { epoch: frames[genie].epoch, seq: 1, x: 1, y: 0, action: 'dash' })
  tick(100)
  expect(session.view()).toMatchObject({ winner: 'genie', cue: { kind: 'result' } })
  expect(frames[runner].winner).toBe('genie')
  expect(workers.map((p) => p.out)).toEqual([300, 300])
  tick(5100)
  expect(session.view().iqRecap?.humans).toMatchObject([
    { id: runner, before: 100, after: 55 },
    { id: worker, before: 100, after: 70 },
  ])
  tick(iqRecapMs(3))
  tick(flightMs)
  expect(views[runner].player.iq).toBe(55)
  expect(views[worker].player.iq).toBe(70)
  expect(views[genie].player.iq).toBe(100)
  session.dispose()
})

it('keeps standard demo seats and twist on invalid URL parameters', () => {
  expect(geenScenario(defaults, new URLSearchParams('seats=8.5&twist=no'))).toEqual(
    scenario(defaults, 'geen'),
  )
})

it('omits Long Wings in Grounded, keeping five repeatable Queen choices', () => {
  const catalog = games.geen.wishes('genie', 'grounded')
  expect(catalog.some((w) => w.id === 'wings')).toBe(false)
  expect(catalog.filter((w) => !w.unique).length).toBeGreaterThanOrEqual(5)
  expect(games.geen.wishes('genie', 'classic').some((w) => w.id === 'wings')).toBe(true)
  const state = geenScenario(defaults, new URLSearchParams({ twist: 'grounded' }))
  state.players[0].wishIds = ['wings']
  expect(() => validateProgression(state, games)).toThrow('owned wishes')
  state.twist = 'classic'
  expect(() => validateProgression(state, games)).not.toThrow()
})

it.each(twists)('offers Worker Wings once and gates all three upgrades in $name', ({ id }) => {
  const pool = games.geen.wishes('humans', id)
  const state = geenScenario(defaults, new URLSearchParams({ twist: id }))
  const worker = state.players[1]
  const wings = pool.find((w) => w.id === 'flight')!
  expect(canTake(wings, [], 3)).toBe(true)
  expect(canTake(wings, ['flight'], 3)).toBe(false)
  for (const key of ['tailwind', 'plummet', 'stamina']) {
    const upgrade = pool.find((w) => w.id === key)!
    expect(canTake(upgrade, [], 3)).toBe(false)
    expect(canTake(upgrade, ['flight', key], 3)).toBe(true)
    worker.wishIds = [key]
    expect(() => validateProgression(state, games)).toThrow()
    worker.wishIds = ['flight', key, key]
    expect(() => validateProgression(state, games)).not.toThrow()
  }
  expect(build(false, ['tailwind', 'plummet', 'stamina'])).toEqual(build(false, []))
})

it('isolates the flight and kick demo builds from fresh games', () => {
  const demo = geenScenario(defaults, new URLSearchParams('seats=3&twist=grounded&builds'))
  expect(() => validateProgression(demo, games)).not.toThrow()
  expect(demo.players[1].wishIds).toEqual(['flight', 'tailwind', 'plummet', 'stamina'])
  expect(demo.players[2].wishIds).toEqual(['punt', 'boot', 'rubber'])
  expect(geenScenario(defaults, new URLSearchParams()).players.every((p) => !p.wishIds.length)).toBe(true)
})
