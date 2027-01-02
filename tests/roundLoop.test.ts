import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { start as startGeen } from '../src/arcade/geen/start'
import { heartAttack } from '../src/arcade/heart'
import { startPenguins } from '../src/arcade/penguins'
import { endingTicks, hz } from '../src/arcade/penguins/match'
import { startShowdown } from '../src/showdown'
import type { Delivery, Round } from '../src/types'

// Drive real simulations and phone frames without loading graphics or audio.
const view = { draw: vi.fn(), stop: vi.fn() }
vi.mock('../src/arcade/geen/render', () => ({ display: () => view }))
vi.mock('../src/arcade/heart/draw', () => ({ renderer: () => view }))
vi.mock('../src/arcade/penguins/view', () => ({ display: () => view }))
vi.mock('../src/showdown/view', () => ({ arenaDisplay: () => view, prepareShowdown: vi.fn() }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function host() {
  const pending = new Map<number, () => void>()
  let request = 0
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) => {
    pending.set(++request, frame)
    return request
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pending.delete(id))
  const document = {
    createElement: () => ({ remove() {}, setAttribute() {}, getContext: () => ({}) }),
  }
  vi.stubGlobal('document', document)
  let now = 0
  function draw(ms: number) {
    now = ms
    expect(pending.size).toBe(1)
    const [[id, frame]] = pending
    pending.delete(id)
    frame()
    return frame
  }
  const packets: { id: string; delivery: Delivery; data: unknown }[] = []
  const finish = vi.fn()
  const round = {
    screen: { append() {}, ownerDocument: document } as unknown as HTMLElement,
    players: ['G', 'A', 'B'].map((id) => ({
      id,
      name: id,
      iq: 100,
      genieousness: 0,
      hasOrangeHead: false,
      wishIds: [],
    })),
    roundNumber: 1,
    twist: 'classic',
    genieId: 'G',
    options: structuredClone(defaults),
    now: () => now,
    random: () => 0.5,
    silent: true,
    adjustIq: vi.fn(),
    send: (id, data, delivery = 'reliable') => packets.push({ id, data, delivery }),
    finish,
  } satisfies Round
  return { round, draw, pending, packets, finish }
}

it('keeps each phone cadence, resets only the reconnecting seat and skips missed sends', () => {
  for (const [start, interval, initialEpoch] of [
    [heartAttack.start, 4, 0],
    [startGeen, 3, 1],
    [startPenguins, 3, 1],
  ] as const) {
    const { round, draw, pending, packets } = host()
    const game = start(round)
    const tick = (n: number) => draw((n * 1000) / hz + 1e-6)
    function batch(at: number, delivery: Delivery) {
      expect(packets).toHaveLength(3)
      expect(packets.map((p) => p.id).sort()).toEqual(['A', 'B', 'G'])
      for (const p of packets) expect(p).toMatchObject({ delivery, data: { tick: at } })
      packets.length = 0
    }
    batch(0, 'reliable')
    tick(interval - 1)
    expect(packets).toHaveLength(0)
    tick(interval)
    batch(interval, 'fast')
    tick(59)
    batch(59, 'fast')
    tick(60)
    expect(packets).toHaveLength(0)
    tick(59 + interval)
    batch(59 + interval, 'reliable')
    tick(125)
    batch(125, 'reliable')
    const stale = tick(126)
    game.paused!(true)
    batch(126, 'reliable')
    game.paused!(true)
    stale()
    expect(pending.size).toBe(0)
    game.reconnect!('missing')
    game.reconnect!('A')
    expect(packets).toMatchObject([
      { id: 'A', delivery: 'reliable', data: { tick: 126, epoch: initialEpoch + 2 } },
    ])
    packets.length = 0
    game.paused!(false)
    game.paused!(false)
    batch(126, 'reliable')
    // Only Omega Genie starts a new send interval on resume.
    const next = (start === heartAttack.start ? 126 : 125) + interval
    tick(next - 1)
    expect(packets).toHaveLength(0)
    tick(next)
    batch(next, 'fast')
    game.stop!()
    stale()
    expect(pending.size).toBe(0)
  }
})

it('sends the Penguin winner once and leaves the ending visible until stop', () => {
  const { round, draw, pending, packets, finish } = host()
  round.options.minigames.penguins.durationSeconds = 1
  const game = startPenguins(round)
  packets.length = 0
  draw(1000)
  expect(packets).toHaveLength(3)
  for (const p of packets)
    expect(p).toMatchObject({
      delivery: 'reliable',
      data: { tick: hz, ending: 0, winner: expect.any(Object) },
    })
  draw(1000 + ((endingTicks - 1) * 1000) / hz)
  expect(packets).toHaveLength(3)
  expect(finish).not.toHaveBeenCalled()
  const stale = draw(1000 + (endingTicks * 1000) / hz)
  stale()
  expect(finish).toHaveBeenCalledOnce()
  expect(view.stop).not.toHaveBeenCalled()
  expect(pending.size).toBe(0)
  game.stop()
  game.stop()
  expect(view.stop).toHaveBeenCalledOnce()
})

it('draws Bumper Balls immediately, sends each countdown beat and resumes reliably', () => {
  const { round, draw, packets } = host()
  let time = -6.8
  const game = startShowdown(round, () => time)
  function check(expected: Delivery) {
    expect(packets).toHaveLength(3)
    for (const p of packets) expect(p).toMatchObject({ delivery: expected, data: { time } })
    packets.length = 0
  }
  check('reliable')
  time = -6.7
  draw(0)
  check('fast')
  for (time = -5; time <= 0; time++) {
    draw(0)
    check('reliable')
    draw(0)
    expect(packets).toHaveLength(0)
  }
  time = 0
  game.paused!(true)
  game.paused!(false)
  check('reliable')
  time = 1
  draw(1000)
  check('fast')
  game.stop!()
})
