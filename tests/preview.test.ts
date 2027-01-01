import { afterEach, expect, it, vi } from 'vitest'
import { games } from '../src/catalog'
import { playPreview } from '../src/demo/preview'
import type { Round } from '../src/types'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('rotates the selected game every seven active seconds and stops all bot input on exit', () => {
  vi.useFakeTimers()
  const screen = { replaceChildren: vi.fn() } as unknown as HTMLElement
  const clips: Round[] = []
  const input = vi.fn()
  const stop = vi.fn()
  const paused = vi.fn()
  vi.spyOn(games.horseRace, 'start').mockImplementation((round) => {
    clips.push(round)
    for (const p of round.players) round.send(p.id, { choices: [1, 3, 4] })
    return { input, stop, paused }
  })
  const draws = vi.spyOn(Math, 'random')
  const changes: number[] = []
  const preview = playPreview(screen, 'horseRace', 'sprint', 'cat', (index) => changes.push(index))
  expect(changes).toEqual([0])
  expect(input.mock.calls.map(([id]) => id)).toEqual(clips[0].players.map((p) => p.id))
  vi.advanceTimersByTime(2123)
  preview.paused(true)
  const time = clips[0].now()
  const sent = input.mock.calls.length
  vi.advanceTimersByTime(15000)
  expect(clips[0].now()).toBe(time)
  expect(input).toHaveBeenCalledTimes(sent)
  preview.paused(false)
  expect(paused.mock.calls).toEqual([[true], [false]])
  vi.advanceTimersByTime(4876)
  expect(changes).toEqual([0])
  vi.advanceTimersByTime(1)
  expect(changes).toEqual([0, 1])
  expect(stop).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(14000)
  expect(changes).toEqual([0, 1, 2, 0])
  for (const clip of clips) {
    expect(clip.screen).toBe(screen)
    expect(clip.silent).toBe(true)
    expect(clip.twist).toBe('sprint')
    expect(clip.players.filter((p) => p.mask).map((p) => [p.id, p.mask])).toEqual([[clip.genieId, 'cat']])
  }
  expect(draws).not.toHaveBeenCalled()
  preview.stop()
  input.mockClear()
  vi.advanceTimersByTime(21000)
  expect(input).not.toHaveBeenCalled()
  expect(stop).toHaveBeenCalledTimes(4)
  expect(vi.getTimerCount()).toBe(0)
})
