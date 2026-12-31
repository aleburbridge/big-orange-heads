// Print the four sheets from Cloud Palace, cut 1. Keep the study's 5% bleed for tilt.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } })
  await page.route('http://study.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (/^\/public\/art\/[\w-]+\.webp$/.test(path)) return route.fulfill({ path: path.slice(1) })
    return route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><main style="height:100vh"></main></body>',
    })
  })
  await page.goto('http://study.test/docs/')
  await page.addScriptTag({ path: 'docs/backdrops.js' })
  const sheets = await page.evaluate(async () => {
    await prints
    const stage = document.querySelector('main')
    compose(stage, 'clouds', 2654435761)
    return Array.from(stage.children, (canvas) => canvas.toDataURL('image/webp', 0.94))
  })
  const names = ['stars', 'moon', 'far', 'near']
  if (sheets.length !== names.length) throw Error('Check the Cloud Palace layer order in docs/backdrops.js')
  await mkdir('src/sky', { recursive: true })
  for (const [i, name] of names.entries()) {
    await writeFile('src/sky/' + name + '.webp', Buffer.from(sheets[i].split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
