import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import type { Showdown } from '../../showdown/types'
import { startTemple } from './index'
import { draw, drawXp } from './draw'
import { endTicks, hz, introTicks, type Frame } from './match'

vi.mock('./draw', () => ({
  artReady: () => true,
  draw: vi.fn(),
  drawXp: vi.fn(),
  preload: vi.fn(),
  describe: () => '',
}))
vi.mock('./media', () => ({ cutaways: () => ({ image: vi.fn(), pause: vi.fn(), stop: vi.fn() }) }))
afterEach(() => vi.unstubAllGlobals())

function host(stride: number, opening = false, attack = false) {
  const node = () => ({
    append() {},
    remove() {},
    setAttribute() {},
    getContext() {
      return {}
    },
    style: { setProperty() {} },
    classList: { add() {}, toggle() {} },
  })
  vi.stubGlobal('document', { createElement: node })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  let now = 0
  let frame = () => {}
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => {
    frame = f
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = () => {}
  })
  const messages = new Map<string, Frame>()
  const delivered = new Map<string, string | undefined>()
  const finish = vi.fn()
  const round: Showdown = {
    options: structuredClone(defaults),
    players: (opening ? ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8'] : ['Genie', 'H1', 'H2', 'H3']).map(
      (id) => ({
        id,
        name: id,
        iq: 100,
        wishIds: [],
        hasOrangeHead: false,
      }),
    ),
    genieId: opening ? '' : 'Genie',
    screen: node() as unknown as HTMLElement,
    random: () => (opening ? 0.99 : 0.3),
    now: () => (now * 1000) / hz + 1e-6,
    finish,
    send(id, data, delivery) {
      delivered.set(id, delivery)
      messages.set(id, data as Frame)
    },
  }
  const handle = startTemple(round)
  const last = () => messages.get('H1')!
  function advance(ticks: number) {
    const until = now + ticks
    while (now < until) {
      now = Math.min(until, now + stride)
      frame()
    }
  }
  vi.clearAllMocks()
  advance(introTicks)
  // The runners animate through the intro with the same XP.
  expect(vi.mocked(draw).mock.calls.length).toBeGreaterThan(3)
  expect(drawXp).toHaveBeenCalledTimes(opening ? 8 : 3)
  advance(4)
  expect(last().ghosts).toHaveLength(opening ? 7 : 2)
  handle.paused!(true)
  const paused = last()
  handle.input!('H1', { epoch: paused.epoch, seq: 1, swipe: 'right' })
  handle.reconnect!('H1')
  handle.paused!(false)
  handle.input!('H1', { epoch: paused.epoch, seq: 2, swipe: 'right' })
  expect(last().lane).toBe(0)
  expect(last().epoch).toBeGreaterThan(paused.epoch)
  if (attack) {
    advance(8 * hz + 8 - now)
    const epoch = messages.get('Genie')!.epoch
    handle.reconnect('Genie')
    handle.input('Genie', { lane: -1, seq: 1, epoch })
    expect(last().anvil).toBeUndefined()
    handle.input('Genie', { lane: 1, seq: 1, epoch: epoch + 1 })
    const drop = { lane: 1, impact: now + 90 }
    expect(messages.get('Genie')).toMatchObject({ tick: now, cooldown: 8, dropping: 1 })
    for (const id of ['H1', 'H2', 'H3']) {
      expect(messages.get(id)).toMatchObject({ tick: now, anvil: drop })
      expect(delivered.get(id)).toBe('reliable')
    }
    advance(4)
    expect(delivered.get('H1')).toBe('fast')
    advance(10)
    handle.reconnect('H1')
    expect(last().anvil).toEqual(drop)
    handle.paused(true)
    handle.paused(false)
    expect(last().anvil).toEqual(drop)
    advance(drop.impact + 2 - now)
    for (const id of ['H1', 'H2', 'H3']) {
      expect(messages.get(id)?.shatter).toBeGreaterThan(0)
      expect(delivered.get(id)).toBe('reliable')
    }
    handle.stop()
    return now
  }
  for (let i = 0; i < 180 * hz && !last().winner; i += stride) advance(stride)
  const final = last()
  expect(final.ghosts).toEqual([])
  const winner = opening ? 'H8' : 'H1'
  expect(final.winner).toBe(winner)
  expect(finish).not.toHaveBeenCalled()
  advance(endTicks - final.ending - 1)
  handle.paused!(true)
  handle.reconnect!('H1')
  expect(last().ending).toBe(endTicks - 1)
  expect(finish).not.toHaveBeenCalled()
  handle.paused!(false)
  advance(1)
  advance(hz)
  handle.stop!()
  expect(finish).toHaveBeenCalledExactlyOnceWith({ winner })
  expect([...messages.keys()].sort()).toEqual(round.players.map((p) => p.id).sort())
  return final.tick
}

it('locks the same finish at different drawing rates, resumes the last ending tick and settles once', () => {
  expect(host(1)).toBe(host(17))
})

it('lets all eight seats race for the first Genie without sending anvil controls', () => {
  host(17, true)
})

it('delivers a reliable lane warning to every runner and preserves its deadline on reconnect and pause', () => {
  host(1, false, true)
})
