import { expect, it, vi } from 'vitest'
import { playVictory, prepareVictory } from '../src/hostAudio'

it('plays Success only on the final win and starts confetti with the music', async () => {
  const success = { duration: 2 }
  const music = { duration: 30 }
  const starts: [unknown, number][] = []
  const ctx = {
    currentTime: 10,
    decodeAudioData: async (url: string) => (url.endsWith('success.webm') ? success : music),
    createBufferSource() {
      return {
        buffer: undefined,
        connect() {},
        start(at: number) {
          starts.push([this.buffer, at])
        },
        stop() {},
      }
    },
  }
  vi.stubGlobal('AudioContext', function () {
    return ctx
  })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({ arrayBuffer: async () => url })),
  )
  vi.stubGlobal('requestAnimationFrame', vi.fn())
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  try {
    const clips = prepareVictory()
    const confetti = vi.fn()
    const endRound = playVictory({ current: 0 }, false, confetti)
    await clips
    expect(fetch).toHaveBeenCalledWith(import.meta.env.BASE_URL + 'music/invincibility.webm')
    expect(starts).toEqual([[music, 11]])
    expect(confetti).not.toHaveBeenCalled()
    ctx.currentTime = 11
    vi.mocked(requestAnimationFrame).mock.calls[0][0](0)
    expect(confetti).toHaveBeenCalledOnce()
    endRound?.()

    const endMatch = playVictory({ current: 0 }, true, confetti)
    await clips
    expect(starts).toEqual([
      [music, 11],
      [success, 11],
      [music, 14],
    ])
    expect(confetti).toHaveBeenCalledOnce()
    ctx.currentTime = 14
    vi.mocked(requestAnimationFrame).mock.calls[1][0](0)
    expect(confetti).toHaveBeenCalledTimes(2)
    endMatch?.()
  } finally {
    vi.unstubAllGlobals()
  }
})
