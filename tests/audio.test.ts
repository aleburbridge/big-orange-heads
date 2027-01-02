import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function device() {
  const played: string[] = []
  const stop = vi.fn()
  const ctx = {
    currentTime: 0,
    state: 'running',
    async resume() {
      this.state = 'running'
    },
    decodeAudioData: vi.fn(async (url: string) => url),
    createBufferSource: () => ({
      buffer: '',
      connect() {},
      start() {
        played.push(this.buffer.split('/').pop()!)
      },
      stop,
    }),
  }
  const AudioContext = vi.fn(function () {
    return ctx
  })
  const fetch = vi.fn(async (url: string) => ({ ok: true, arrayBuffer: async () => url }))
  vi.stubGlobal('window', { AudioContext })
  vi.stubGlobal('fetch', fetch)
  return { ctx, AudioContext, fetch, played, stop }
}

it('shares a gesture unlock across rounds, but pauses and stops only their own voices', async () => {
  const { ctx, AudioContext, played, fetch, stop } = device()
  ctx.state = 'suspended'
  const { installButtonSounds } = await import('../src/hostAudio')
  const { gameAudio } = await import('../src/arcade/gameAudio')
  const phone = new EventTarget() as Document
  installButtonSounds(phone)
  phone.dispatchEvent(new Event('touchend'))
  expect(ctx.state).toBe('running')
  const first = gameAudio('chess', ['start'])!
  const second = gameAudio('chess', ['start'])!
  expect(AudioContext).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledOnce()
  await vi.waitFor(() => expect(first.buffer('start')).toBeDefined())
  first.play('start')
  second.play('start')
  first.pause(true)
  expect(stop).toHaveBeenCalledOnce()
  first.play('start')
  second.play('start')
  first.pause(false)
  first.play('start')
  first.stop()
  first.play('start')
  expect(played).toEqual(Array(4).fill('start.webm'))
  expect(stop).toHaveBeenCalledTimes(2)
  second.stop()
  expect(stop).toHaveBeenCalledTimes(4)
})

it('shares pending loads and retries after HTTP or decode failures', async () => {
  const { ctx, fetch } = device()
  const { roundAudioContext, loadEffect } = await import('../src/audio')
  const audio = roundAudioContext()!
  fetch.mockResolvedValueOnce({ ok: false, arrayBuffer: vi.fn() })
  const failed = loadEffect(audio, 'bad')
  expect(loadEffect(audio, 'bad')).toBe(failed)
  expect(await failed).toBeUndefined()
  expect(ctx.decodeAudioData).not.toHaveBeenCalled()
  ctx.decodeAudioData.mockRejectedValueOnce(new Error('decode failed'))
  expect(await loadEffect(audio, 'bad')).toBeUndefined()
  expect(await loadEffect(audio, 'bad')).toBe('bad')
  expect(await loadEffect(audio, 'bad')).toBe('bad')
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('keeps a muted launch silent until enabled, then cycles joins and cancels late sounds', async () => {
  const { AudioContext, fetch, played, stop } = device()
  vi.stubGlobal('location', { search: '?muted' })
  vi.stubGlobal('document', { hidden: false })
  const { setLobbyMuted, unlockRoundAudio } = await import('../src/audio')
  const { lobbyJoinSound, prepareHostSounds, playCountdown } = await import('../src/hostAudio')
  const joins = lobbyJoinSound()
  prepareHostSounds()
  joins.play()
  unlockRoundAudio()
  expect(AudioContext).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
  setLobbyMuted(false)
  unlockRoundAudio()
  prepareHostSounds()
  const previousBeat = playCountdown(5)
  previousBeat?.()
  playCountdown(4)
  await vi.waitFor(() => expect(played).toHaveLength(1))
  for (let i = 0; i < 5; i++) {
    joins.play()
    await Promise.resolve()
  }
  expect(played).toEqual(['foil-4.webm', ...[1, 2, 3, 4, 1].map((i) => 'trumpet-' + i + '.webm')])
  expect(stop).toHaveBeenCalledOnce()
  joins.play()
  joins.stop()
  setLobbyMuted(true)
  joins.play()
  playCountdown(4)
  await Promise.resolve()
  expect(played).toHaveLength(6)
})

it('keeps effects enabled with the browser lobby preference, even without storage', async () => {
  device()
  const { setLobbyMuted, lobbyMuted, roundAudioContext } = await import('../src/audio')
  vi.stubGlobal('localStorage', undefined)
  setLobbyMuted(true)
  expect(lobbyMuted()).toBe(true)
  expect(roundAudioContext()).toBeDefined()
})
