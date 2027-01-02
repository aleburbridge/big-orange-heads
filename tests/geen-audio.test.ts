import { afterEach, expect, it, vi } from 'vitest'
import { soundBank } from '../src/arcade/geen/audio'

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllGlobals()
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
      const voice = {
        addEventListener() {},
        buffer: '',
        playbackRate: { value: 1 },
        start,
        stop,
        connect: () => ({ connect() {} }),
      }
      voices.push(voice)
      return voice
    },
    createGain: () => ({ gain: { value: 0 } }),
    close: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
  }
  vi.stubGlobal('window', new EventTarget())

  const fetch = vi.fn(async (url: string) => ({ ok: true, arrayBuffer: async () => url }))
  vi.stubGlobal('fetch', fetch)
  expect(soundBank()).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
  vi.stubGlobal('window', {
    AudioContext: function () {
      return ctx
    },
  })
  const bank = soundBank()!
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(fetch).toHaveBeenCalledTimes(16)
  bank.cue('throw')
  bank.cue('throw')
  bank.cue('score')
  bank.cue('death')
  expect(voices.map((v) => v.buffer.split('/').pop())).toEqual(['throw.webm', 'score.webm', 'ko.webm'])
  expect(voices[0].playbackRate.value).toBeCloseTo(1.2919)
  expect(voices[1].playbackRate.value).toBeGreaterThanOrEqual(1.202558)
  expect(voices[1].playbackRate.value).toBeLessThanOrEqual(1.358301)
  bank.pause(true)
  bank.cue('pickup')
  expect(start).toHaveBeenCalledTimes(3)
  expect(stop).toHaveBeenCalledTimes(3)
  expect(ctx.suspend).not.toHaveBeenCalled()
  bank.pause(false)
  bank.cue('respawn')
  ctx.currentTime = 0.4
  bank.cue('respawn')
  expect(stop).toHaveBeenCalledTimes(4)
  bank.stop()
  bank.cue('dash')
  expect(start).toHaveBeenCalledTimes(5)
  expect(ctx.close).not.toHaveBeenCalled()
})
