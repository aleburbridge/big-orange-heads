import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const base = '/big-orange-heads/'
const server = await preview({
  base,
  build: { outDir: 'release/pages' },
  preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('websocket', (socket) => errors.push(socket.url()))
  page.on('response', (response) => {
    if (response.status() >= 400 || !new URL(response.url()).pathname.startsWith(base))
      errors.push(response.url())
  })
  await page.goto(server.resolvedUrls.local[0] + '?demo')
  const ready = page.frameLocator('iframe').locator('.ready-cta:enabled')
  await ready.waitFor()
  assert.deepEqual(await page.locator('.who b').allTextContents(), ['Grant', 'Peaches', 'Olive', 'Pip'])
  await page.getByRole('button', { name: 'Lobby' }).waitFor()
  for (const title of ['Horse Race', 'Phone Throw', 'Don’t Spill', 'Punching', 'Async Chess', 'Crownfall']) {
    if (title !== 'Horse Race') {
      await page.getByRole('button', { name: 'New demo' }).click()
      await page.locator('dialog').getByRole('button', { name: title, exact: true }).click()
    }
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    await ready.click()
    await page.locator('.game-screen:visible').waitFor()
    await page.waitForLoadState('networkidle')
    assert.deepEqual(errors, [])
    console.log('Passed · static demo', title)
  }
} finally {
  await browser?.close()
  await server.close()
}
