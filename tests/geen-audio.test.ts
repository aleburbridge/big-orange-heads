import { afterEach, expect, it, vi } from 'vitest'
import { soundBank } from '../src/arcade/geen/audio'
import { hostAudioContext } from '../src/hostAudio'

vi.mock('../src/hostAudio', () => ({ hostAudioContext: vi.fn() }))
afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('loads no effects while the host audio context is disabled', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  expect(soundBank()).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
})

it('plays the event clips once, varies pitch within the source range and respects pause and teardown', async () => {
  const start = vi.fn()
  const stop = vi.fn()
  const voices: { buffer: string; playbackRate: { value: number } }[] = []
  const ctx = {
    currentTime: 0,
    state: 'running',
    decodeAudioData: async (url: string) => url,
    createBufferSource() {
      const voice = { buffer: '', playbackRate: { value: 1 }, start, stop, connect: () => ({ connect() {} }) }
      voices.push(voice)
      return voice
    },
    createGain: () => ({ gain: { value: 0 } }),
    close: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
  }
  vi.stubGlobal('window', new EventTarget())
  vi.mocked(hostAudioContext).mockReturnValue(ctx as unknown as AudioContext)
  const fetch = vi.fn(async (url: string) => ({ arrayBuffer: async () => url }))
  vi.stubGlobal('fetch', fetch)
  const bank = soundBank()!
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(fetch).toHaveBeenCalledTimes(16)
  bank.cue('throw')
  bank.cue('throw')
  bank.cue('score')
  bank.cue('death')
  expect(voices.map((v) => v.buffer.split('/').pop())).toEqual(['throw.wav', 'score.wav', 'ko.wav'])
  expect(voices[0].playbackRate.value).toBeCloseTo(1.2919)
  expect(voices[1].playbackRate.value).toBeGreaterThanOrEqual(1.202558)
  expect(voices[1].playbackRate.value).toBeLessThanOrEqual(1.358301)
  bank.pause(true)
  bank.cue('pickup')
  expect(start).toHaveBeenCalledTimes(3)
  bank.pause(false)
  bank.cue('respawn')
  ctx.currentTime = 0.4
  bank.cue('respawn')
  expect(stop).toHaveBeenCalledOnce()
  bank.stop()
  bank.cue('dash')
  expect(start).toHaveBeenCalledTimes(5)
  expect(ctx.close).toHaveBeenCalledOnce()
})
