import { createPlayer } from '../players'
import { it, expect, vi, afterEach } from 'vitest'
import settings from '../../spec/big-orange-heads-options.json'
import { dontSpill, phoneThrow, punching } from './index'
import { averages, detector } from './punch'
import { liquid, tilt } from './spill'
import { upward, swipePower } from './throw'
import type { Round, Side } from '../types'
import { applyResult } from '../roundEffects'

vi.mock('../Lettering', () => ({
  ink: (node: HTMLElement, text: string) => {
    node.textContent = text
  },
}))
afterEach(() => vi.unstubAllGlobals())
function rig(n = 3) {
  const box = () => ({ style: {}, append() {}, remove() {} })
  vi.stubGlobal('document', { createElement: box })
  let tick = () => {},
    now = 0
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    tick = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  const players = Array.from({ length: n }, (_, i) =>
    createPlayer(String(i), String(i), settings.startingStats),
  )
  const messages: Record<string, Record<string, unknown>> = {}
  const wins: Side[] = []
  const round: Round = {
    screen: box() as unknown as HTMLElement,
    players,
    genieId: '0',
    options: structuredClone(settings),
    roundNumber: 6,
    now: () => now,
    emit: vi.fn(),
    random: () => 0.2,
    send: (id, m) => (messages[id] = m as Record<string, unknown>),
    finish: (side, fn) => {
      wins.push(side)
      applyResult(players, round.emit, fn)
    },
  }
  return {
    round,
    players,
    wins,
    messages,
    advance(ms: number) {
      now += ms
      tick()
    },
  }
}

it('checks thresholds and timers by exact key', () => {
  const options = structuredClone(settings)
  options.minigames.punching.resetAccelerationMps2 = 7
  options.minigames.dontSpill.durationSeconds = -1
  options.minigames.phoneThrow.attempts = 0.5
  expect(() => punching.validate(options)).toThrow('minigames.punching.resetAccelerationMps2')
  expect(() => dontSpill.validate(options)).toThrow('minigames.dontSpill.durationSeconds')
  expect(() => phoneThrow.validate(options)).toThrow('minigames.phoneThrow.attempts')
})
it('counts distinct outward strikes, excludes slow returns and enforces recovery', () => {
  const d = detector(6, 2, 180)
  const hit = (x: number, t: number) => d.sample({ x, y: 0, z: 0 }, t)
  expect(hit(6, 0)).toBe(true)
  expect(hit(7, 20)).toBe(false)
  hit(1, 60)
  expect(hit(8, 130)).toBe(false)
  hit(0, 180)
  expect(hit(-7, 260)).toBe(false)
  hit(1, 300)
  expect(hit(8, 350)).toBe(true)
})
it('uses unrounded team averages, including idle players', () => {
  const result = (...scores: number[]) => averages(scores, 0, () => 'genie').winner
  expect(result(12, 14, 6)).toBe('genie')
  expect(result(12, 13, 12)).toBe('humans')
  expect(result(12, 14, 0)).toBe('genie')
  expect(result(12, 13)).toBe('humans')
})
it('restores progress, ignores stale packets and settles one IQ penalty', () => {
  const { round, messages, wins } = rig()
  const game = punching.start(round)
  const score = (id: string, score: number, final = true) => game.input!(id, { score, final })
  score('0', 12)
  score('0', 19, false)
  score('1', 13, false)
  score('1', 10, false)
  game.reconnect!('1')
  expect(messages[1].score).toBe(13)
  score('1', 13)
  score('2', NaN)
  score('3', 5)
  game.paused!(true)
  score('2', 1)
  expect(wins).toHaveLength(0)
  game.paused!(false)
  score('2', 12)
  score('2', 15)
  expect(wins).toEqual(['humans'])
  expect(round.players[0].stats.iq).toBe(91)
})

it('settles Punching from the last valid running score when final packets never arrive', () => {
  const { round, wins, advance, messages } = rig(2)
  const game = punching.start(round)
  game.input!('0', { score: 7, final: false })
  game.input!('1', { score: 6, final: true })
  game.input!('0', { score: 4, final: false })
  advance(round.options.minigames.punching.durationSeconds * 1000 + 1999)
  expect(wins).toEqual([])
  advance(1)
  expect(wins).toEqual(['genie'])
  game.input!('0', { score: 0, final: true })
  game.reconnect!('0')
  expect(messages[0]).toMatchObject({ score: 7, final: true })
  advance(3000)
  expect(wins).toEqual(['genie'])
  game.stop!()
})

it('keeps the last Liquid reading, never crediting a silent phone with a full glass', () => {
  const { round, wins, advance, messages } = rig(2)
  const game = dontSpill.start(round)
  game.input!('1', { score: 73, final: false })
  game.input!('1', { score: 78, final: false })
  advance(round.options.minigames.dontSpill.durationSeconds * 1000)
  expect(wins).toEqual([])
  advance(2000)
  expect(wins).toEqual(['humans'])
  for (const id of ['0', '1']) game.reconnect!(id)
  expect(messages[0]).toMatchObject({ score: 0, final: true })
  expect(messages[1]).toMatchObject({ score: 73, final: true })
  game.stop!()
})

it('expires an unarmed throw and allows a fresh retry, ignoring the old launch', () => {
  const { round, wins, advance, messages } = rig(2)
  round.modifier = { id: 'retry', side: 'humans' }
  const game = phoneThrow.start(round)
  const window = round.options.minigames.phoneThrow.startWindowSeconds * 1000
  advance(window + 999)
  expect(messages[1].used).toBe(0)
  advance(1)
  expect(messages[0]).toMatchObject({ used: 1, attempts: 1, height: 0 })
  expect(messages[1]).toMatchObject({ used: 1, attempts: 2, deadline: window * 2 + 1000, armed: false })
  advance(1500)
  expect(wins).toEqual([])
  game.input!('1', { type: 'arm', attempt: 1 })
  game.input!('1', { type: 'launch', attempt: 0, height: 8 })
  game.input!('1', { type: 'launch', attempt: 1, height: 2 })
  game.reconnect!('1')
  expect(messages[1]).toMatchObject({ used: 2, height: 2 })
  advance(1100)
  expect(wins).toEqual(['humans'])
  game.stop!()
})

it('expires a missing armed launch while preserving the best completed throw', () => {
  const { round, wins, advance, messages } = rig(2)
  round.modifier = { id: 'retry', side: 'humans' }
  const game = phoneThrow.start(round)
  for (const id of ['0', '1']) {
    game.input!(id, { type: 'arm', attempt: 0 })
    game.input!(id, { type: 'launch', attempt: 0, height: id === '1' ? 3 : 1 })
  }
  game.input!('1', { type: 'arm', attempt: 1 })
  advance(round.options.minigames.phoneThrow.gestureWindowSeconds * 1000 + 1000)
  expect(messages[1]).toMatchObject({ used: 2, armed: false, height: 3 })
  advance(1100)
  expect(wins).toEqual(['humans'])
  game.stop!()
})

it('projects upward acceleration and accepts only armed launches once', () => {
  expect(upward({ x: 5, y: 4, z: 0 }, { x: 5, y: 14, z: 0 })).toBe(4)
  const { round, messages, wins, advance } = rig(2)
  const game = phoneThrow.start(round)
  const launch = (id: string, height: number) => game.input!(id, { type: 'launch', attempt: 0, height })
  launch('0', 30)
  game.input!('0', { type: 'arm', attempt: 0 })
  game.reconnect!('0')
  expect(messages[0].armed).toBe(true)
  launch('0', 1)
  launch('0', 30)
  game.input!('1', { type: 'arm', attempt: 0 })
  launch('1', 4)
  advance(2000)
  expect(wins).toEqual(['humans'])
})
it('measures both axes and drains by excess degrees with clamping', () => {
  expect(tilt(0, 12, 0).degrees).toBeCloseTo(12)
  expect(tilt(12, 0, 90).x).toBeCloseTo(tilt(0, 12, 0).x)
  expect(liquid(100, 8, 8, 0.5, 20000)).toBe(100)
  expect(liquid(100, 10, 8, 0.5, 20000)).toBe(80)
  expect(liquid(50, 20, 8, 0.5, 20000)).toBe(0)
})
it('scales Genie advantage to the roster and applies the winning modifier', () => {
  const { round, messages, wins, players } = rig(8)
  players[1].stats.strength += 2
  round.modifier = { id: 'lip', side: 'humans' }
  const game = dontSpill.start(round)
  expect(messages[0].tolerance).toBeCloseTo(10.1)
  expect(messages[1].tolerance).toBeCloseTo(11.2)
  for (const p of round.players) game.input!(p.id, { score: p.id === '6' ? 99 : 75, final: true })
  expect(wins).toEqual(['humans'])
})

it('keeps touch usable when denied and waits for a real reading after permission', async () => {
  const elements = new Map<string, HTMLElement>()
  const node = () =>
    ({
      append(child: HTMLElement) {
        elements.set(child.className, child)
      },
      classList: { add() {} },
      remove() {},
    }) as unknown as HTMLElement
  vi.stubGlobal('document', { createElement: node })
  let tick = () => {}
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    tick = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  const events = Object.assign(new EventTarget(), {
    DeviceMotionEvent: {
      requestPermission: vi.fn().mockResolvedValueOnce('denied').mockResolvedValue('granted'),
    },
    isSecureContext: true,
    setTimeout,
  })
  vi.stubGlobal('window', events)
  let now = 0
  const send = vi.fn()
  const game = punching.controller({ root: node(), options: settings, now: () => now, playerId: 'a', send })
  const notice = elements.get('mo-note')!
  const mode = elements.get('mo-mode')!
  const press = () => mode.onclick!.call(mode, {} as PointerEvent)
  const sample = (x: number | null) =>
    events.dispatchEvent(Object.assign(new Event('devicemotion'), { acceleration: { x, y: 0, z: 0 } }))
  await press()
  expect(notice.textContent).toContain('Permission denied')
  await press()
  sample(null)
  expect(notice.textContent).toContain('Checking')
  sample(7)
  expect(notice.textContent).toBe('Motion active')
  expect(send).not.toHaveBeenCalled()
  game.receive!({ type: 'begin', score: 0, gap: 180, sensitivity: 1 })
  sample(8)
  expect(send).toHaveBeenCalledWith({ score: 1, final: false }, 'fast')
  game.paused!(true)
  now = 2000
  sample(0)
  sample(8)
  expect(send).toHaveBeenCalledTimes(1)
  game.paused!(false)
  now = 15001
  sample(0)
  sample(8)
  tick()
  expect(send).toHaveBeenLastCalledWith({ score: 1, final: true })
  game.stop!()
})

it('rewards quick full swipes without maxing every brisk swipe', () => {
  const swing = (speed: number, travel = 0.8) => swipePower(speed, travel, 1700)
  expect(swing(3000)).toBeGreaterThan(swing(1500))
  expect(swing(4500)).toBeGreaterThan(swing(3000))
  expect(swing(3000, 0.15)).toBeLessThan(swing(1500))
  expect(swing(3000) ** 2).toBeGreaterThan(swing(2000) ** 2 * 1.14)
})
