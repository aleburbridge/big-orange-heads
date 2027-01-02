import { expect, it, vi } from 'vitest'
import { masks } from '../src/genie/selection'
import { selectionSound } from '../src/selectionSounds'

it('assigns distinct mask and special wish sounds while varying ordinary selections', () => {
  const clips = Object.keys(masks).map(selectionSound)
  expect(new Set(clips).size).toBe(clips.length)
  for (const url of clips) expect(url).toMatch(/mask-select-\d+\.webm$/)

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
