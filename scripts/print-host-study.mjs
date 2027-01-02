// Capture only the public Ready tableau. Keep the guide usable from file://.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { format, resolveConfig } from 'prettier'
import { preview } from 'vite'

const file = 'docs/host.html'
const source = await readFile(file, 'utf8')
const server = await preview({
  base: '/big-orange-heads/',
  build: { outDir: 'release/pages' },
  preview: { host: '127.0.0.1', port: 0 },
})
try {
  const browser = await chromium.launch()
  try {
    // Reduced motion shows the sticker instead of running the race.
    const page = await browser.newPage({ reducedMotion: 'no-preference' })
    await page.clock.install()
    await page.goto(server.resolvedUrls.local[0] + '?demo=midgame')
    await page.frameLocator('iframe').locator('.ready-cta:enabled').waitFor()
    // Canvas pixels don't survive cloneNode. Save the opening pack alongside the offline study.
    const race = page.locator('.preview-screen .ar-broadcast')
    await race.waitFor()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 300)))
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('.preview-screen .ar-broadcast')
        return canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] === 255
      },
      undefined,
      { polling: 50 },
    )
    const still = await race.evaluate((canvas) => canvas.toDataURL('image/webp', 0.92))
    await writeFile('assets/sprites/host-preview.webp', Buffer.from(still.split(',')[1], 'base64'))
    const print = await page.locator('.match .depth-scene').evaluate((scene) => {
      const copy = scene.cloneNode(true)
      copy.removeAttribute('style')
      const poster = document.createElement('img')
      poster.setAttribute('src', '../assets/sprites/host-preview.webp')
      poster.alt = ''
      copy.querySelector('.preview-screen').replaceChildren(poster)
      for (const icon of copy.querySelectorAll('.scrap-human')) {
        const url = icon.style.getPropertyValue('--human-icon')
        if (url)
          icon.style.setProperty(
            '--human-icon',
            url.replace('/big-orange-heads/assets/sprites/art/', '../assets/sprites/art/'),
          )
      }
      return copy.outerHTML
    })
    const area = /<!-- begin host print -->[\s\S]*?<!-- end host print -->/
    if (!area.test(source) || !print.includes('forum-face')) throw Error('Check host print and Ready scene')
    const updated = source.replace(
      area,
      () => '<!-- begin host print -->\n' + print + '\n<!-- end host print -->',
    )
    await writeFile(file, await format(updated, { ...(await resolveConfig(file)), filepath: file }))
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
