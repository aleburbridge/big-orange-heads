import { afterEach, expect, it, vi } from 'vitest'
import { chessModel } from '../src/arcade/chessModels'
import { raceImage } from '../src/arcade/raceSilks'
import { loadArt, ready, texture } from '../src/arcade/temple/art'
import { preloadImage, spriteBatch } from '../src/imageAssets'

afterEach(() => vi.unstubAllGlobals())

it('redraws once per finished batch, isolates displays and detaches late callbacks on stop', () => {
  vi.stubGlobal('Image', class {})
  const redraw = vi.fn()
  const tv = spriteBatch({ onReady: redraw })
  const phone = spriteBatch()
  const guard = tv.load('guard.png')
  const mask = tv.load('mask.png')
  expect(tv.load('guard.png')).toBe(guard)
  expect(phone.load('guard.png')).not.toBe(guard)
  guard.onload!(new Event('load'))
  expect(redraw).not.toHaveBeenCalled()
  mask.onerror!(new Event('error'))
  expect(redraw).toHaveBeenCalledOnce()
  expect(tv.load('mask.png')).toBe(mask)
  expect(phone.ready()).toBe(false)
  const next = tv.load('new-mask.png')
  next.onload!(new Event('load'))
  expect(redraw).toHaveBeenCalledTimes(2)
  const late = tv.load('burst.png')
  tv.clear()
  expect(late.onload).toBeNull()
  expect(late.onerror).toBeNull()
  expect(tv.size).toBe(0)
  expect(phone.size).toBe(1)
})

it('waits for every inline Temple texture and uses the missing tile for failed requests', () => {
  const images: HTMLImageElement[] = []
  vi.stubGlobal(
    'Image',
    class {
      constructor() {
        images.push(this as unknown as HTMLImageElement)
      }
    },
  )
  const fallback = { getContext: () => ({ fillRect() {} }) }
  vi.stubGlobal('document', { createElement: () => fallback })
  loadArt()
  const gold = texture('gold_block') as HTMLImageElement
  const shadow = texture('shadow')
  for (const image of images) if (image !== gold) image.onload!(new Event('load'))
  expect(ready()).toBe(false)
  gold.onerror!(new Event('error'))
  expect(ready()).toBe(true)
  loadArt()
  expect(texture('gold_block')).toBe(fallback)
  expect(texture('shadow')).toBe(shadow)
})

it('keeps progressive sprites independent of decode and preserves chess and race failure policies', async () => {
  const decode = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('decode failed'))
  vi.stubGlobal(
    'Image',
    class {
      decode = decode
    },
  )
  expect(preloadImage('clock.png').src).toBe('clock.png')
  expect(decode).not.toHaveBeenCalled()
  decode.mockResolvedValueOnce(undefined)
  const still = chessModel('q', false)
  expect(chessModel('q', false)).toBe(still)
  await expect(still).resolves.toContain('black-q-still.webp')
  await expect(chessModel('q', true)).resolves.toBeUndefined()
  await expect(raceImage('field.webp')).rejects.toThrow('decode failed')
  expect(decode).toHaveBeenCalledTimes(3)
})
