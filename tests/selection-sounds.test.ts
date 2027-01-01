import { expect, it, vi } from 'vitest'
import { masks } from '../src/genie/selection'
import { selectionSound } from '../src/selectionSounds'

it('keeps a distinct recording for every mask', () => {
  const clips = Object.keys(masks).map(selectionSound)
  expect(new Set(clips).size).toBe(clips.length)
  for (const url of clips) expect(url).toMatch(/mask-select-\d+\.webm$/)
})

it('draws from five Ready and ordinary wish variants and reserves the special recordings', () => {
  using random = vi.spyOn(Math, 'random')
  for (let i = 1; i <= 5; i++) {
    random.mockReturnValue((i - 0.5) / 5)
    expect(selectionSound('ready')).toContain(`ready-select-${i}.webm`)
    expect(selectionSound('common')).toContain(`wish-select-${i}.webm`)
    expect(selectionSound('head')).toBe(selectionSound('common'))
  }
  random.mockClear()
  expect(selectionSound('rare')).toContain('wish-select-rare.webm')
  expect(selectionSound('legendary')).toContain('wish-select-legendary.webm')
  expect(selectionSound(undefined)).toBeUndefined()
  expect(random).not.toHaveBeenCalled()
})
