import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
const register = JSON.parse(await readFile('spec/clippings.json', 'utf8'))
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const [name, [index]] of Object.entries(register.assets)) {
    if (!name.startsWith('human-')) continue
    const [file, , clip] = register.clippings[index]
    const data = await readFile('assets/sprites/portraits/' + file.replace(/\.[^.]+$/, '.webp'), 'base64')
    const result = await page.evaluate(
      async ({ data, clip }) => {
        const img = new Image()
        img.src = 'data:image/webp;base64,' + data
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 384
        const c = canvas.getContext('2d')
        const path = clip.slice(6, -2)
        const bounds = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        bounds.innerHTML = '<path d="' + path + '"/>'
        document.body.append(bounds)
        const { x, y, width, height } = bounds.getBBox()
        const scale = 376 / Math.max(width, height)
        c.translate(192, 192)
        c.scale(scale, scale)
        c.translate(-x - width / 2, -y - height / 2)
        c.clip(new Path2D(path))
        c.drawImage(img, 0, 0)
        return canvas.toDataURL('image/webp', 0.96)
      },
      { data, clip },
    )
    await writeFile('assets/sprites/art/' + name, Buffer.from(result.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
