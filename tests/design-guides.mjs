// Run from the repository root after installing Playwright Chromium.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference' })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('requestfailed', (request) => errors.push(request.url()))
  page.on('pageerror', (error) => errors.push(error.message))
  const open = (file, hash = '') => page.goto(pathToFileURL('docs/' + file + '.html').href + hash)
  await open('ui-design')
  const missing = await page
    .locator('nav a')
    .evaluateAll((links) => links.filter((a) => !document.querySelector(a.hash)).map((a) => a.hash))
  assert.deepEqual(missing, [])
  assert.equal(page.frames().length, 4)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [820, 768],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    for (const frame of page.frames()) {
      const fits = await frame.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          (window === top || document.documentElement.scrollHeight <= innerHeight + 1),
      )
      assert.ok(fits, frame.url() + ' overflows at ' + width)
    }
  }
  const button = (id) => page.locator('#' + id)
  async function checkControls(target) {
    const initial = await target.evaluate((node) => getComputedStyle(node).transform)
    await button('replay').click()
    await page.waitForFunction(() => {
      const frame = document.querySelector('.frame')
      if (frame) return parseFloat(frame.style.getPropertyValue('--roll')) !== 0
      return document.querySelector('.case').getAnimations().length > 0
    })
    await button('still').click()
    assert.ok(await button('replay').isDisabled())
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
    await button('side').press('Enter')
    const side = await target.evaluate((node) => getComputedStyle(node).transform)
    assert.notEqual(side, initial)
    await button('apart').press('Space')
    assert.notEqual(await target.evaluate((node) => getComputedStyle(node).transform), side)
    assert.equal(await button('side').getAttribute('aria-pressed'), 'false')
    await button('apart').click()
    await button('still').click()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => document.querySelector('#still').disabled)
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
    await button('side').click()
    assert.equal(await button('side').getAttribute('aria-pressed'), 'true')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
  await open('host', '#forum')
  assert.equal(await page.locator('.forum-face').count(), 2)
  await checkControls(page.locator('.jumbotron'))
  await page.locator('a[href="#palace"]').click()
  await page.waitForSelector('[data-view="palace"]')
  assert.equal(await page.locator('.cloud-palace > div').count(), 4)
  await checkControls(page.locator('.backdrop-camera .layers'))
  await page.locator('a[href="#scene"]').click()
  await page.waitForSelector('.roster:visible')
  assert.ok(await button('side').isHidden())
  const tilt = await page.locator('.sticker-horseRace .hat').evaluate((hat) => {
    const wave = hat.getAnimations().find((a) => a.animationName === 'wave-up')
    wave.pause()
    return [0, 750, 1500].map((time) => {
      wave.currentTime = time
      const matrix = new DOMMatrix(getComputedStyle(hat).transform)
      return Math.round((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI)
    })
  })
  assert.deepEqual(tilt, [-24, 32, -24])
  await open('wish-book')
  await checkControls(page.locator('.book'))
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button('side').click()
  await page.locator('.pick').first().click()
  await page.setViewportSize({ width: 568, height: 320 })
  await page.locator('.pick').last().click()
  await page.locator('.seal').click()
  assert.equal(await page.locator('.seal').textContent(), 'Choose again')
  assert.deepEqual(errors, [])
  console.log('Guide, host views and Wish Book passed offline.')
} finally {
  await browser.close()
}
