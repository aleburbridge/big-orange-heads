// Keep the study's 5% bleed for tilt. Use --orrery to print the phone sheets.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'

const browser = await chromium.launch()
try {
  const phone = process.argv.includes('--orrery')
  const viewport = phone ? { width: 1080, height: 1920 } : { width: 2560, height: 1440 }
  const page = await browser.newPage({ viewport })
  await page.route('http://study.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (/^\/assets\/sprites\/art\/[\w-]+\.webp$/.test(path)) return route.fulfill({ path: path.slice(1) })
    return route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><main style="height:100vh"></main></body>',
    })
  })
  await page.goto('http://study.test/studies/')
  await page.addScriptTag({ path: 'studies/backdrops.js' })
  const sheets = await page.evaluate(async (phone) => {
    await prints
    const stage = document.querySelector('main')
    compose(stage, phone ? 'orrery' : 'clouds', Math.imul(phone ? 4 : 1, 2654435761))
    return Array.from(stage.children, (canvas) => canvas.toDataURL('image/webp', 0.94))
  }, phone)
  // The controller positions the two planets separately and reuses its own loose stars.
  const names = phone ? ['meteors', 'atlas', 'orbits', null, null] : ['stars', 'moon', 'far', 'near']
  if (sheets.length !== names.length) throw Error('Check the sky layer order in studies/backdrops.js')
  await mkdir('assets/sprites/sky', { recursive: true })
  for (const [i, name] of names.entries()) {
    if (!name) continue
    await writeFile('assets/sprites/sky/' + name + '.webp', Buffer.from(sheets[i].split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
