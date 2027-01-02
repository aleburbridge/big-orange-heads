import { showdownIds } from '../src/showdown/titles'
import { afterEach, expect, it, vi } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { scenario } from '../src/demo/scenario'
import { hostAudioContext, roundAudioContext } from '../src/hostAudio'
import { Session } from '../src/session'

vi.mock('../src/hostAudio', () => ({ hostAudioContext: vi.fn(), roundAudioContext: vi.fn() }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([...Object.keys(games), ...showdownIds])(
  '%s releases each silent preview and keeps normal round audio available',
  (id) => {
    const frames = new Map<number, () => void>()
    let key = 0
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
      frames.set(++key, fn)
      return key
    })
    vi.stubGlobal('cancelAnimationFrame', (n: number) => frames.delete(n))
    const matchMedia = () => ({ matches: false })
    vi.stubGlobal('window', { matchMedia, clearTimeout })
    vi.stubGlobal('matchMedia', matchMedia)
    vi.stubGlobal(
      'Image',
      class {
        complete = true
        removeAttribute() {}
      },
    )
    vi.stubGlobal('Path2D', class {})
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    vi.stubGlobal('fetch', async () => ({ ok: false }))
    const videoSource = vi.fn()
    const fillText = vi.fn()
    const createElement = (tag?: string) => ({
      set src(value: string) {
        if (tag === 'video') videoSource(value)
      },
      style: { setProperty() {} },
      classList: { toggle() {}, contains: () => false },
      append() {},
      remove() {},
      setAttribute() {},
      removeAttribute() {},
      load() {},
      getContext() {
        return new Proxy(
          {
            canvas: this,
            fillText,
            measureText: () => ({ width: 1 }),
            createLinearGradient: () => ({ addColorStop() {} }),
          },
          { get: (obj, k) => Reflect.get(obj, k) ?? (() => {}) },
        )
      },
    })
    vi.stubGlobal('document', { createElement, fonts: { load: async () => {} } })
    const screen = {
      ...createElement(),
      ownerDocument: document,
      replaceChildren() {},
    } as unknown as HTMLElement
    for (const silent of [true, true, undefined]) {
      let now = 0
      const saved = scenario(defaults, id)
      const session = new Session(saved, { screen, games, silent, clock: () => now, send() {}, changed() {} })
      session.start()
      const { roundId } = session.view()
      for (const p of saved.players) session.input(p.id, { type: 'ready', roundId })
      if (id === 'horseRace')
        for (const p of saved.players) session.input(p.id, { type: 'control', roundId, data: { horse: 1 } })
      function nextFrame() {
        for (const [index, paint] of [...frames]) {
          frames.delete(index)
          paint()
        }
      }
      if (id === 'heartAttack' || id === 'geen') {
        nextFrame()
        fillText.mockClear()
        nextFrame()
        expect(fillText).not.toHaveBeenCalled()
      }
      now = 7000
      nextFrame()
      if (id === 'heartAttack' || id === 'geen') expect(fillText).toHaveBeenCalled()
      expect(frames.size).toBe(1)
      session.dispose()
      expect(frames.size).toBe(0)
      const audible = ['heartAttack', 'geen', 'penguins', 'horseRace'].includes(id)
      expect(hostAudioContext).toHaveBeenCalledTimes(!silent && audible ? 1 : 0)
      expect(roundAudioContext).toHaveBeenCalledTimes(!silent && id === 'asyncChess' ? 1 : 0)
      expect(videoSource).toHaveBeenCalledTimes(!silent && id === 'templeRun' ? 1 : 0)
    }
  },
)
