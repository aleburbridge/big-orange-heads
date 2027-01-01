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
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    await page.goto(server.resolvedUrls.local[0] + '?demo=midgame')
    await page.frameLocator('iframe').locator('.ready-cta:enabled').waitFor()
    const print = await page.locator('.match .depth-scene').evaluate((scene) => {
      const copy = scene.cloneNode(true)
      copy.removeAttribute('style')
      for (const icon of copy.querySelectorAll('img.stat-icon')) {
        icon.src = '../public/art/stats/' + icon.src.split('/').pop()
      }
      for (const icon of copy.querySelectorAll('.scrap-human')) {
        const url = icon.style.getPropertyValue('--human-icon')
        if (url)
          icon.style.setProperty('--human-icon', url.replace('/big-orange-heads/art/', '../public/art/'))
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
