import { expect, it, vi } from 'vitest'
import { playShowdownMusic, prepareShowdownMusic } from '../src/hostAudio'

it('preloads once, cancels late playback and resumes the loop at the paused position', async () => {
  const start = vi.fn()
  const stop = vi.fn()
  const clip = { duration: 92 }
  const ctx = {
    currentTime: 10,
    decodeAudioData: async () => clip,
    createBufferSource: vi.fn(() => ({ connect: vi.fn(), start, stop, loop: false })),
  }
  const fetch = vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }))
  vi.stubGlobal('AudioContext', function () {
    return ctx
  })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('fetch', fetch)
  try {
    const elapsed = { current: 0 }
    const loaded = prepareShowdownMusic()
    playShowdownMusic(elapsed)?.()
    await loaded
    expect(start).not.toHaveBeenCalled()
    const pause = playShowdownMusic(elapsed)
    await loaded
    expect(fetch).toHaveBeenCalledExactlyOnceWith(import.meta.env.BASE_URL + 'music/lasvegas.mp3')
    expect(ctx.createBufferSource.mock.results[0].value.loop).toBe(true)
    expect(start).toHaveBeenCalledWith(10, 0)
    ctx.currentTime = 105
    pause?.()
    expect(stop).toHaveBeenCalledOnce()
    ctx.currentTime = 120
    const finish = playShowdownMusic(elapsed)
    await loaded
    expect(start).toHaveBeenLastCalledWith(120, 3)
    finish?.()
    expect(stop).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
  }
})
