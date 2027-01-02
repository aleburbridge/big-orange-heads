import { globSync, openSync, readSync, closeSync } from 'node:fs'
import { expect, it } from 'vitest'

it('keeps recorded audio in Opus WebM across imported and public assets', () => {
  const paths = globSync('{assets,public,src}/**/*').filter((file) =>
    /\.(webm|wav|mp3|aac|m4a|ogg|oga|opus|flac|aif|aiff)$/i.test(file),
  )
  expect(paths.length).toBeGreaterThan(0)
  // Inspect container and track metadata only. Chromium exercises real decoding in gameSound.mjs.
  const bytes = Buffer.alloc(4096)
  for (const path of paths) {
    expect(path).toMatch(/\.webm$/)
    const fd = openSync(path, 'r')
    try {
      const header = bytes.subarray(0, readSync(fd, bytes))
      expect(header.readUInt32BE(0), path).toBe(0x1a45dfa3)
      for (const marker of ['webm', 'A_OPUS', 'OpusHead']) expect(header.includes(marker), path).toBe(true)
    } finally {
      closeSync(fd)
    }
  }
})
