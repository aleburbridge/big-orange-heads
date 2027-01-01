import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../../../spec/big-orange-heads-options.json'
import type { Round, RoundEffect, Side } from '../../types'
import { templeRun } from './index'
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

function host(stride: number, roundNumber: number) {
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
  const finish = vi.fn<(winner: Side, effect?: RoundEffect) => void>()
  const result = vi.fn()
  const round: Round = {
    options: structuredClone(defaults),
    players: ['Genie', 'H1', 'H2', 'H3'].map((id) => ({
      id,
      name: id,
      stats: defaults.startingStats,
      hasOrangeHead: false,
    })),
    genieId: 'Genie',
    roundNumber,
    screen: node() as unknown as HTMLElement,
    random: () => 0.3,
    emit: vi.fn(),
    now: () => (now * 1000) / hz + 1e-6,
    result,
    finish,
    send(id, data) {
      messages.set(id, data as Frame)
    },
  }
  const handle = templeRun.start(round)
  const last = () => messages.get('H1')!
  function advance(ticks: number) {
    const until = now + ticks
    while (now < until) {
      now = Math.min(until, now + stride)
      frame()
    }
  }
  advance(introTicks + 4)
  handle.paused!(true)
  const paused = last()
  handle.input!('H1', { epoch: paused.epoch, seq: 1, swipe: 'right' })
  handle.reconnect!('H1')
  handle.paused!(false)
  handle.input!('H1', { epoch: paused.epoch, seq: 2, swipe: 'right' })
  expect(last().lane).toBe(0)
  expect(last().epoch).toBeGreaterThan(paused.epoch)
  for (let i = 0; i < 180 * hz && !last().winner; i += stride) advance(stride)
  const final = last()
  expect(final.winner).toBe('genie')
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
  expect(result).toHaveBeenCalledOnce()
  expect(finish).toHaveBeenCalledOnce()
  const adjust = vi.fn()
  finish.mock.calls[0][1]!(adjust)
  expect(adjust).toHaveBeenCalledTimes(4)
  expect(adjust).toHaveBeenCalledWith('H1', 'iq', roundNumber === 1 ? -4 : -8)
  return final.tick
}

it('locks the same finish at different drawing rates, resumes the last ending tick and applies IQ once', () => {
  expect(host(1, 1)).toBe(host(17, 11))
})
