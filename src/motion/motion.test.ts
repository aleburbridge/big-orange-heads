import { createPlayer } from '../players'
import { it, expect, vi, afterEach } from 'vitest'
import settings from '../../spec/big-orange-heads-options.json'
import { dontSpill, phoneThrow, punching } from './index'
import { averages, detector } from './punch'
import { liquid, tilt } from './spill'
import { upward } from './throw'
import { access, requestSensors } from './access'
import type { Game, Round, Side } from '../types'
import { applyResult } from '../roundEffects'

vi.mock('../Lettering', () => ({
  ink: (node: HTMLElement, text: string) => {
    node.textContent = text
  },
}))
afterEach(() => vi.unstubAllGlobals())
function rig(n = 3) {
  const elements = new Map<string, HTMLElement>()
  const box = () => ({
    classList: { toggle: vi.fn() },
    style: { setProperty() {} },
    append(child: HTMLElement) {
      elements.set(child.className, child)
    },
    remove() {},
  })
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
    elements,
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
it('rearms after silence without repeating a sustained jab or counting a return', () => {
  const d = detector(3.8, 2, 180)
  const hit = (x: number, t: number) => d.sample({ x, y: 0, z: 0 }, t)
  expect(hit(4, 0)).toBe(true)
  for (let t = 100; t <= 1500; t += 100) expect(hit(4, t)).toBe(false)
  expect(hit(4, 4500)).toBe(true)
  expect(hit(-4, 6000)).toBe(false)
  expect(hit(4, 6250)).toBe(true)
})
it('uses unrounded team averages, including idle players', () => {
  const result = (...scores: number[]) => averages(scores, 0, () => 'genie').winner
  expect(result(12, 14, 6)).toBe('genie')
  expect(result(12, 13, 12)).toBe('humans')
  expect(result(12, 14, 0)).toBe('genie')
  expect(result(12, 13)).toBe('humans')
})
it('shows live Punching averages without drawing a tie result until settlement', () => {
  const { round, wins, elements } = rig(4)
  round.genieId = '2'
  const random = vi.fn(() => 0.25)
  const result = vi.fn()
  const game = punching.start({ ...round, random, result })
  try {
    const standings = elements.get('mo-objective')!
    expect(standings.textContent).toBe('Genie 0 vs Humans 0')
    game.input!('2', { score: 3, final: true })
    game.input!('0', { score: 7, final: true })
    game.input!('1', { score: 0, final: true })
    expect(standings.textContent).toBe('Genie 3 vs Humans 2.33')
    game.input!('3', { score: 2, final: false })
    expect(standings.textContent).toBe('Genie 3 vs Humans 3')
    expect(random).not.toHaveBeenCalled()
    game.input!('3', { score: 2, final: true })
    game.input!('3', { score: 2, final: true })
    expect(random).toHaveBeenCalledOnce()
    expect(result).toHaveBeenCalledExactlyOnceWith('Humans averaged 3 punches · Genie 3 · Coin flip')
    expect(wins).toEqual(['humans'])
  } finally {
    game.stop!()
  }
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

it('plays Don’t Spill music only while the 40-second round clock runs', () => {
  const { round, advance, elements } = rig(2)
  vi.stubGlobal('window', new EventTarget())
  const track = {
    paused: true,
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    remove: vi.fn(),
    volume: 1,
  }
  vi.stubGlobal('Audio', function () {
    return track
  })
  const game = dontSpill.start(round)
  try {
    advance(0)
    expect(track.play).not.toHaveBeenCalled()
    advance(20_000)
    expect(track.play).toHaveBeenCalledOnce()
    expect(elements.get('mo-time')!.textContent).toBe('20.0s')
    game.paused!(true)
    expect(track.pause).toHaveBeenCalledOnce()
    game.paused!(false)
    advance(19_500)
    expect(track.play).toHaveBeenCalledTimes(2)
    expect(track.volume).toBe(0.5)
    advance(500)
    expect(track.pause).toHaveBeenCalledTimes(2)
    advance(2000)
    expect(track.play).toHaveBeenCalledTimes(2)
  } finally {
    game.stop!()
  }
  expect(track.remove).toHaveBeenCalledOnce()
})

it('leaves a spilling glass animated when another player sends a reading', () => {
  const { round, elements } = rig(2)
  const game = dontSpill.start(round)
  try {
    // The element map retains the last lane for each class.
    const cup = elements.get('mo-cup')!
    game.input!('1', { score: 92, final: false })
    game.input!('0', { score: 100, final: false })
    expect(cup.classList.toggle).toHaveBeenLastCalledWith('mo-dripping', true)
    game.input!('1', { score: 92, final: false })
    expect(cup.classList.toggle).toHaveBeenLastCalledWith('mo-dripping', false)
  } finally {
    game.stop!()
  }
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

it('expires a missed throw and allows a fresh retry, ignoring the old launch', () => {
  const { round, wins, advance, messages } = rig(2)
  round.modifier = { id: 'retry', side: 'humans' }
  const game = phoneThrow.start(round)
  const window = round.options.minigames.phoneThrow.startWindowSeconds * 1000
  advance(window + 999)
  expect(messages[1].used).toBe(0)
  advance(1)
  expect(messages[0]).toMatchObject({ used: 1, attempts: 1, height: 0 })
  expect(messages[1]).toMatchObject({ used: 1, attempts: 2, deadline: window * 2 + 1000 })
  advance(1500)
  expect(wins).toEqual([])
  game.input!('1', { type: 'launch', attempt: 0, height: 8 })
  game.input!('1', { type: 'launch', attempt: 1, height: 2 })
  game.reconnect!('1')
  expect(messages[1]).toMatchObject({ used: 2, height: 2 })
  advance(1100)
  expect(wins).toEqual(['humans'])
  game.stop!()
})

it('expires a missing valid launch while preserving the best completed throw', () => {
  const { round, wins, advance, messages } = rig(2)
  round.modifier = { id: 'retry', side: 'humans' }
  const game = phoneThrow.start(round)
  for (const id of ['0', '1']) {
    game.input!(id, { type: 'launch', attempt: 0, height: id === '1' ? 3 : 1 })
  }
  advance(round.options.minigames.phoneThrow.startWindowSeconds * 1000 + 1000)
  expect(messages[1]).toMatchObject({ used: 2, height: 3 })
  advance(1100)
  expect(wins).toEqual(['humans'])
  game.stop!()
})

it('projects upward acceleration and accepts only valid launches once', () => {
  expect(upward({ x: 5, y: 4, z: 0 }, { x: 5, y: 14, z: 0 })).toBe(4)
  const { round, messages, wins, advance } = rig(2)
  const game = phoneThrow.start(round)
  const launch = (id: string, height: number) => game.input!(id, { type: 'launch', attempt: 0, height })
  launch('0', 31)
  game.reconnect!('0')
  expect(messages[0].used).toBe(0)
  launch('0', 1)
  launch('0', 30)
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

function controllerRig(definition: Game) {
  const elements = new Map<string, HTMLElement>()
  const node = () =>
    ({
      append(child: HTMLElement) {
        elements.set(child.className, child)
      },
      classList: { add() {}, toggle() {} },
      style: { setProperty() {} },
      setPointerCapture() {},
      setAttribute() {},
      clientWidth: 358,
      clientHeight: 354,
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
  const game = definition.controller({ root: node(), options: settings, now: () => now, playerId: 'a', send })
  return {
    game,
    elements,
    events,
    send,
    setTime(ms: number) {
      now = ms
    },
    tick: () => tick(),
  }
}

it('requests both iOS permissions inside one gesture and reuses each outcome independently', async () => {
  const motion = vi.fn().mockResolvedValue('granted')
  const tilt = vi.fn().mockResolvedValue('denied')
  vi.stubGlobal('window', {
    isSecureContext: true,
    DeviceMotionEvent: { requestPermission: motion },
    DeviceOrientationEvent: { requestPermission: tilt },
  })
  const result = requestSensors()
  expect(motion).toHaveBeenCalledOnce()
  expect(tilt).toHaveBeenCalledOnce()
  expect(await result).toContain('Permission denied')
  expect(await access('motion')).toBe('granted')
  expect(await access('tilt')).toBe('denied')
  expect(motion).toHaveBeenCalledOnce()
  expect(tilt).toHaveBeenCalledOnce()
})

it('explains why insecure or unavailable motion cannot be enabled', async () => {
  vi.stubGlobal('window', { isSecureContext: false })
  expect(await requestSensors()).toContain('HTTPS')
  vi.stubGlobal('window', { isSecureContext: true })
  expect(await requestSensors()).toContain('unavailable')
})

it('renews motion on Ready after a reload with no Join gesture', async () => {
  const { game, events } = controllerRig(phoneThrow)
  await Promise.resolve()
  await Promise.resolve()
  const permission = events.DeviceMotionEvent.requestPermission
  expect(permission).not.toHaveBeenCalled()
  events.dispatchEvent(new Event('click'))
  expect(permission).toHaveBeenCalledOnce()
  game.stop?.()
  events.dispatchEvent(new Event('click'))
  expect(permission).toHaveBeenCalledOnce()
})
it('keeps touch usable when denied and waits for a real reading after permission', async () => {
  const { game, elements, events, send, setTime, tick } = controllerRig(punching)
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
  setTime(2000)
  sample(0)
  sample(8)
  expect(send).toHaveBeenCalledTimes(1)
  game.paused!(false)
  setTime(15001)
  sample(0)
  sample(8)
  tick()
  expect(send).toHaveBeenLastCalledWith({ score: 1, final: true })
  game.stop!()
})

it('starts on motion alone and flushes a peak even when the sensor goes quiet', async () => {
  const { game, elements, events, send, setTime, tick } = controllerRig(phoneThrow)
  try {
    const mode = elements.get('mo-mode')!
    for (let i = 0; i < 2; i++) await mode.onclick!.call(mode, {} as PointerEvent)
    const sample = (z: number) =>
      events.dispatchEvent(
        Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x: 0, y: 0, z } }),
      )
    sample(-9.8)
    game.receive!({ type: 'begin', attempts: 1, used: 0, max: 30, deadline: 5000, height: 0 })
    game.paused!(true)
    sample(-14)
    game.paused!(false)
    tick()
    expect(send).not.toHaveBeenCalled()
    sample(-15.8)
    setTime(200)
    tick()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'launch', attempt: 0, height: expect.any(Number) })
    expect(send.mock.calls[0][0].height).toBeGreaterThan(5)
  } finally {
    game.stop!()
  }
})

it.each([-1, 1])('detects a first raw reading during a lift with polarity %i', async (sign) => {
  const { game, elements, events, send, setTime, tick } = controllerRig(phoneThrow)
  try {
    const mode = elements.get('mo-mode')!
    for (let i = 0; i < 2; i++) await mode.onclick!.call(mode, {} as PointerEvent)
    game.receive!({ type: 'begin', attempts: 1, used: 0, max: 30, deadline: 5000, height: 0 })
    events.dispatchEvent(
      Object.assign(new Event('devicemotion'), {
        accelerationIncludingGravity: { x: 0, y: sign * 15.81, z: 0 },
      }),
    )
    setTime(200)
    tick()
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0].height).toBeCloseTo(7.5)
  } finally {
    game.stop!()
  }
})

it('expires a phone with no usable motion and ignores touch', () => {
  const { game, elements, send, setTime, tick } = controllerRig(phoneThrow)
  game.receive!({ type: 'begin', attempts: 1, used: 0, max: 30, deadline: 5000, height: 0 })
  expect(elements.get('mo-pad')!.onclick).toBeFalsy()
  setTime(5000)
  tick()
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'launch', attempt: 0, height: 0 })
  game.stop!()
})

it('keeps a drag on its original scale and never spills the same elapsed time twice', () => {
  function drag(resize: boolean, rewind: boolean) {
    const { game, elements, send, setTime, tick } = controllerRig(dontSpill)
    const pad = elements.get('mo-pad')!
    const point = (clientX: number) => ({ pointerId: 1, clientX, clientY: 100 }) as PointerEvent
    try {
      game.receive!({ type: 'begin', score: 100, rate: 0.5, tolerance: 8 })
      pad.onpointerdown!.call(pad, point(100))
      if (resize) Object.assign(pad, { clientHeight: 270 })
      pad.onpointermove!.call(pad, point(50))
      for (const ms of rewind ? [500, 300, 600] : [500, 600]) {
        setTime(ms)
        tick()
      }
      expect(send).toHaveBeenCalledTimes(2)
      return send.mock.calls
    } finally {
      game.stop!()
    }
  }
  const steady = drag(false, false)
  expect(steady[1][0].score).toBeLessThan(100)
  expect(drag(true, false)).toEqual(steady)
  expect(drag(false, true)).toEqual(steady)
})
it('calibrates at Go, retains quiet sensors, and penalizes a stationary glass', async () => {
  vi.useFakeTimers()
  const { events, game, elements, setTime, send, tick } = controllerRig(dontSpill)
  try {
    Object.assign(events, { DeviceOrientationEvent: {}, screen: { orientation: { angle: 0 } } })
    const mode = elements.get('mo-mode')!
    await mode.onclick!.call(mode, {} as PointerEvent)
    const tilt = (beta: number, gamma: number) =>
      events.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }))
    tilt(36, 19)
    game.receive!({ type: 'begin', score: 100, rate: 0.5, tolerance: 8 })
    setTime(80)
    tick()
    expect(send.mock.lastCall?.[0]).toMatchObject({ score: 100, angle: 0 })
    vi.advanceTimersByTime(4000)
    expect(elements.get('mo-note')!.textContent).toBe('Motion active')
    setTime(1250)
    tick()
    expect(send.mock.lastCall?.[0].score).toBeLessThan(100)
    tilt(47, 33)
    setTime(1330)
    tick()
    expect(send.mock.lastCall?.[0].angle).toBeGreaterThan(12)
  } finally {
    game.stop!()
    vi.useRealTimers()
  }
})
