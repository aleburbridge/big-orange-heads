import { expect, it } from 'vitest'
import { assets, clippings } from '../spec/clippings.json'

it('keeps the portrait and archived chess printers pointed at their source crops', () => {
  for (const [name, indices] of Object.entries(assets)) {
    for (const i of indices) expect(clippings[i], name).toBeDefined()
    if (name.startsWith('human-')) {
      const [file, , clip] = clippings[indices[0]]
      expect(file, name).toMatch(/^(big-orange-head|steeplechase-\w+)\.png$/)
      expect(clip, name).toMatch(/^path\('/)
    }
  }
  const pieces = Object.entries(assets)
    .filter(([, [index]]) => clippings[index]?.[0] === 'white-pieces.png')
    .map(([name]) => name)
  expect(pieces.sort()).toEqual([
    'bishop.webp',
    'king.webp',
    'knight.webp',
    'pawn.webp',
    'queen.webp',
    'rook.webp',
  ])
})
