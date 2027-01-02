import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const { assets, clippings } = JSON.parse(await readFile('spec/clippings.json', 'utf8'))
const photo = await readFile('assets/sprites/chess/white-pieces.webp', 'base64')
const pieces = Object.entries(assets).filter(([, [index]]) => clippings[index]?.[0] === 'white-pieces.png')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const images = await page.evaluate(
    async ({ photo, pieces, clippings }) => {
      const source = new Image()
      source.src = 'data:image/webp;base64,' + photo
      await source.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 320
      const board = canvas.getContext('2d')
      board.shadowColor = '#2a182cd9'
      board.shadowBlur = 10
      board.shadowOffsetY = 4
      board.imageSmoothingQuality = 'high'

      return pieces.map(([name, [index]]) => {
        const [, crop] = clippings[index]
        const [x, y, width, height] = crop.map((percent, i) =>
          Math.round((percent * (i % 2 ? source.height : source.width)) / 100),
        )
        const cutout = document.createElement('canvas')
        cutout.width = width
        cutout.height = height
        const ctx = cutout.getContext('2d')
        ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
        const pixels = ctx.getImageData(0, 0, width, height)
        const { data } = pixels
        let top = height
        let bottom = 0
        // Key out the black cloth and remove its contribution to the soft edges.
        for (let i = 0; i < data.length; i += 4) {
          const alpha = Math.min(1, Math.max(0, (data[i + 1] - 28) / 90))
          data[i + 3] = 255 * alpha
          if (alpha >= 0.5) {
            const row = Math.floor(i / (width * 4))
            top = Math.min(top, row)
            bottom = row + 1
          }
          if (alpha > 0 && alpha < 1) {
            for (let channel = 0; channel < 3; channel++) data[i + channel] /= alpha
          }
        }
        ctx.putImageData(pixels, 0, 0)

        // Fit each silhouette to the same height, leaving room for the shadow.
        const scale = 296 / (bottom - top)
        board.clearRect(0, 0, 320, 320)
        board.drawImage(
          cutout,
          160 - (width * scale) / 2,
          305 - bottom * scale,
          width * scale,
          height * scale,
        )
        return [name, canvas.toDataURL('image/webp', 0.96)]
      })
    },
    { photo, pieces, clippings },
  )
  for (const [name, data] of images) {
    await writeFile('assets/sprites/art/' + name, Buffer.from(data.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
