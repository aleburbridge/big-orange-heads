import { afterEach, expect, it, vi } from 'vitest'
import running from '../assets/sound/temple-run/running.webm'
import { createGameMusic, musicMode } from '../src/gameMusic'
import type { Phase, RoundCue } from '../src/messages'

afterEach(() => vi.unstubAllGlobals())

it('keeps the waiting sound through the countdown and stays silent after results until Ready', () => {
  const mode = (phase: Phase, cue?: RoundCue) => musicMode({ phase, cue, paused: false })
  expect(mode('ready')).toBe('waiting')
  expect(mode('showdownReady')).toBe('waiting')
  expect(mode('showdown', { kind: 'enter' })).toBe('waiting')
  expect(mode('playing', { kind: 'countdown', count: 1 })).toBe('waiting')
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
  const start = vi.fn()
  const stop = vi.fn()
  const ctx = {
    currentTime: 10,
    decodeAudioData: async () => ({ duration: 61 }),
    createWaveShaper: node,
    createBiquadFilter: () => ({ ...node(), frequency: { value: 0 } }),
    createGain: vi.fn().mockReturnValueOnce(waiting).mockReturnValueOnce(playing).mockImplementation(gain),
    createBufferSource: vi.fn(() => ({ ...node(), start, stop, loop: false })),
  }
  const fetch = vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }))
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
  expect(waiting.gain.setTargetAtTime).toHaveBeenCalledWith(0.22, 10, 0.04)
  expect(playing.gain.setTargetAtTime).toHaveBeenCalledWith(0, 10, 0.04)
  ctx.currentTime = 20
  music.setMode('playing')
  expect(start).toHaveBeenCalledOnce()
  expect(waiting.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 20, 0.04)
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
  expect(fetch).toHaveBeenLastCalledWith(import.meta.env.BASE_URL + 'music/lasvegas.mp3')
  next.dispose()
})
