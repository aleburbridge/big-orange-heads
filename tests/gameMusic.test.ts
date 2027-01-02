import { afterEach, expect, it, vi } from 'vitest'
import running from '../assets/audio/temple-run/running.webm'
import { createGameMusic, gameMusic, musicMode } from '../src/gameMusic'
import type { Phase, RoundCue } from '../src/messages'

afterEach(() => vi.unstubAllGlobals())

it('selects the lobby, countdown, play and results mixes across phase transitions', () => {
  const state = { game: 'horseRace', phase: 'game', cue: undefined, paused: false } as const
  const lobby = gameMusic(undefined, false)
  expect(lobby).toEqual({ name: 'horseRace', mode: 'waiting' })
  expect(gameMusic(undefined, true)).toBeUndefined()
  expect(gameMusic(state, false)).toEqual(lobby)
  expect(gameMusic({ ...state, phase: 'twist' }, false)).toEqual(lobby)
  expect(gameMusic({ ...state, phase: 'ready' }, false)).toEqual(lobby)
  expect(gameMusic({ ...state, phase: 'wish' }, false)).toEqual({ name: 'wishes', mode: 'playing' })
  const showdown = { ...state, game: 'penguins', phase: 'showdownReady' } as const
  for (const kind of ['announce', 'return'] as const)
    expect(gameMusic({ ...showdown, cue: { kind, side: 'humans', showdown: true } }, false)).toBeUndefined()

  const mode = (phase: Phase, cue?: RoundCue) => musicMode({ phase, cue, paused: false })
  expect(mode('ready')).toBe('waiting')
  expect(mode('showdownReady')).toBe('waiting')
  expect(mode('showdown', { kind: 'enter' })).toBe('countdown')
  expect(mode('showdown', { kind: 'intro', durationMs: 1800 })).toBe('countdown')
  expect(mode('playing', { kind: 'countdown', count: 1 })).toBe('countdown')
  expect(mode('showdown')).toBe('playing')
  expect(mode('playing')).toBe('playing')
  expect(musicMode({ phase: 'showdown', cue: undefined, paused: true })).toBe('paused')
  expect(mode('handoff', { kind: 'result', winner: 'Olive' })).toBe('result')
  expect(mode('wish', { kind: 'return', winner: 'Humans' })).toBeUndefined()
  for (const phase of ['wish', 'reveal', 'handoff', 'victory', 'game', 'twist'] as const)
    expect(mode(phase)).toBeUndefined()
})

it('loads each game once, changes the mix in place and fades the loop on results', async () => {
  const node = () => ({ connect: vi.fn((target) => target), disconnect: vi.fn() })
  const gain = () => ({ ...node(), gain: { value: 1, setTargetAtTime: vi.fn() } })
  const waiting = gain()
  const playing = gain()
  const reflection = gain()
  const filter = { ...node(), frequency: { value: 0, setTargetAtTime: vi.fn() } }
  const start = vi.fn()
  const stop = vi.fn()
  const ctx = {
    currentTime: 10,
    decodeAudioData: async () => ({ duration: 61 }),
    sampleRate: 48000,
    createWaveShaper: vi.fn(node),
    createBiquadFilter: () => filter,
    createConvolver: vi.fn(node),
    createBuffer: (numberOfChannels: number, length: number) => ({
      numberOfChannels,
      getChannelData: () => new Float32Array(length),
    }),
    createGain: vi
      .fn()
      .mockReturnValueOnce(waiting)
      .mockReturnValueOnce(playing)
      .mockReturnValueOnce(reflection)
      .mockImplementation(gain),
    createBufferSource: vi.fn(() => ({ ...node(), start, stop, loop: false })),
  }
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
  vi.stubGlobal('AudioContext', function () {
    return ctx
  })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('fetch', fetch)

  const music = createGameMusic('templeRun')!
  music.setMode('waiting')
  await vi.waitFor(() => expect(start).toHaveBeenCalledWith(10, 0))
  expect(fetch).toHaveBeenCalledExactlyOnceWith(running)
  expect(ctx.createBufferSource.mock.results[0].value.loop).toBe(true)
  expect(ctx.createWaveShaper).not.toHaveBeenCalled()
  expect(ctx.createConvolver).toHaveBeenCalledOnce()
  expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(1400, 10, 0.015)
  expect(waiting.gain.setTargetAtTime).toHaveBeenCalledWith(0.22 * Math.cos(Math.PI / 4), 10, 0.04)
  expect(reflection.gain.setTargetAtTime).toHaveBeenCalledWith(0.22 * Math.sin(Math.PI / 4), 10, 0.04)
  expect(playing.gain.setTargetAtTime).toHaveBeenCalledWith(0, 10, 0.04)
  ctx.currentTime = 15
  music.setMode('countdown')
  expect(filter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(3200, 15, 0.015)
  expect(waiting.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.38 * Math.cos(Math.PI / 10), 15, 0.04)
  expect(reflection.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.38 * Math.sin(Math.PI / 10), 15, 0.04)
  ctx.currentTime = 20
  music.setMode('playing')
  expect(start).toHaveBeenCalledOnce()
  expect(waiting.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 20, 0.04)
  expect(reflection.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 20, 0.04)
  expect(playing.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.55, 20, 0.04)

  ctx.currentTime = 74
  music.setMode('paused')
  expect(stop).toHaveBeenCalledOnce()
  ctx.currentTime = 90
  music.setMode('playing')
  expect(start).toHaveBeenLastCalledWith(90, 3)
  music.setMode('result')
  expect(playing.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 90, 0.18)
  expect(stop).toHaveBeenLastCalledWith(91.2)
  music.dispose()

  const late = createGameMusic('bumperBalls')!
  late.setMode('waiting')
  late.dispose()
  const next = createGameMusic('bumperBalls')!
  next.setMode('waiting')
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(3))
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenLastCalledWith(import.meta.env.BASE_URL + 'assets/audio/music/lasvegas.webm')
  expect(ctx.createWaveShaper).toHaveBeenCalledTimes(2)
  expect(ctx.createConvolver).toHaveBeenCalledOnce()
  next.dispose()

  for (const [game, file] of [
    ['horseRace', 'baiana'],
    ['penguins', 'metallic-madness'],
    ['wishes', 'sacred-springs'],
    ['asyncChess', 'async-chess'],
    ['heartAttack', 'omega-genie'],
    ['geen', 'killer-queen-black'],
  ]) {
    const round = createGameMusic(game)!
    round.setMode('waiting')
    expect(fetch).toHaveBeenLastCalledWith(import.meta.env.BASE_URL + 'assets/audio/music/' + file + '.webm')
    round.dispose()
  }
  expect(ctx.createWaveShaper).toHaveBeenCalledTimes(2)
  expect(ctx.createConvolver).toHaveBeenCalledOnce()

  fetch.mockClear().mockRejectedValueOnce(new Error('offline'))
  start.mockClear()
  const retry = createGameMusic('horseRace')!
  retry.setMode('waiting')
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(fetch).toHaveBeenCalledOnce()
  expect(start).not.toHaveBeenCalled()
  retry.setMode('countdown')
  retry.setMode('playing')
  await vi.waitFor(() => expect(start).toHaveBeenCalledOnce())
  expect(fetch).toHaveBeenCalledTimes(2)
  retry.dispose()
})
