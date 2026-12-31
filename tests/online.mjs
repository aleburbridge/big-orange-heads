// Exercise the published UI with independent browsers, including a phone without WebRTC.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { checkEgg } from './genie.mjs'
import { preview } from 'vite'

const base = '/big-orange-heads/'
const server = process.argv[2]
  ? undefined
  : await preview({
      base,
      build: { outDir: 'release/pages' },
      preview: { host: '127.0.0.1', port: 0 },
    })
const url = process.argv[2] ?? server.resolvedUrls.local[0]
const browser = await chromium.launch()
const errors = []
async function tab(width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  return page
}
try {
  const host = await tab(1280, 720)
  await host.goto(url)
  await host.locator('.qr img').waitFor()
  assert.equal(await host.getByRole('button', { name: 'Fullscreen' }).count(), 0)
  const pointer = host.locator('.pointer-hand')
  const palm = host.locator('.palm-hand')
  const finger = await pointer.boundingBox()
  const card = await host.locator('.hero .invitation').boundingBox()
  const qr = await host.locator('.qr img').boundingBox()
  assert.ok(finger.x < card.x + card.width && finger.y + finger.height < qr.y)
  const resting = await palm.boundingBox()
  const face = host.locator('.hero .genie-face')
  await checkEgg(face)
  assert.equal(
    await host
      .locator('.hero .genie-portrait')
      .evaluate((portrait) => getComputedStyle(portrait).backgroundImage),
    'none',
    'The orange portrait should not show behind the egg',
  )
  const timing = await face
    .locator('.eyelid')
    .evaluateAll((lids) => lids.map((lid) => lid.getAnimations()[0].effect.getTiming()))
  assert.equal(timing.length, 2)
  const offset = Math.abs(timing[0].delay - timing[1].delay)
  assert.ok(offset > 0 && offset < 100, 'The two eyelids should blink slightly apart')
  assert.equal(timing[0].duration, timing[1].duration)
  const frames = await face.locator('.open-mouth').evaluate((mouth) => {
    const [cycle] = mouth.getAnimations()
    cycle.pause()
    return [0, 499, 500, 999, 1000].map((time) => {
      cycle.currentTime = time
      return getComputedStyle(mouth).opacity
    })
  })
  assert.deepEqual(frames, ['0', '0', '1', '1', '0'])
  await host.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await face.evaluate((svg) => svg.getAnimations({ subtree: true }).length), 0)
  for (const hand of [pointer, palm])
    assert.equal(await hand.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await host.emulateMedia({ reducedMotion: 'no-preference' })
  await host.getByLabel('Connections').click()
  const link = await host.locator('.join-link').innerText()
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  assert.ok(link.startsWith(url + '#join='))
  const code = new URL(link).hash.slice('#join='.length).slice(0, 8)
  assert.equal(await host.locator('.room-mark').textContent(), 'Room ' + code)
  const join = async (name, direct = true) => {
    const phone = await tab(390, 844)
    if (!direct)
      await phone.addInitScript(() => {
        window.RTCPeerConnection = undefined
      })
    await phone.goto(link)
    await phone.locator('#name').fill(name)
    await phone.locator('form button.action').click()
    return phone
  }
  const phones = [await join('Peaches'), await join('Grant', false), await join('Olive'), await join('Pip')]
  for (const p of phones) await p.locator('.buzz').click()
  await host.locator('.start:enabled').waitFor()
  await palm.evaluate((el) =>
    Promise.all(
      el
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished),
    ),
  )
  const moved = await palm.boundingBox()
  const last = await host.locator('.seated b').last().boundingBox()
  const next = await host.locator('.empty .seat-no').first().boundingBox()
  assert.ok(moved.y > resting.y && moved.y + moved.height / 2 > last.y + last.height)
  assert.ok(moved.y + moved.height / 2 < next.y)
  await host.getByLabel('Connections').click()
  await host.locator('.network-row').filter({ hasText: 'Direct' }).waitFor()
  await host.locator('.network-row').filter({ hasText: 'Firebase' }).waitFor()
  await host.locator('.network-row').filter({ hasText: '1 waves' }).nth(1).waitFor()
  console.log(await host.locator('.network-row').allTextContents())
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  // Choose Horse Race deterministically after the real room and seats are created.
  await host.evaluate(() => {
    Math.random = () => 0.57
  })
  await host.locator('.start').click()
  for (const p of phones) await p.locator('.ready-cta:enabled').click()
  await host.locator('.ar-steed').first().waitFor()
  await host.locator('.match:not(:has([data-flight], .round-panel)) > .game-screen:visible').waitFor()
  if (await host.evaluate(() => document.fullscreenEnabled))
    await host.getByRole('button', { name: 'Fullscreen' }).waitFor()
  const late = await join('Late')
  await late
    .getByRole('alert')
    .filter({ hasText: /progress/ })
    .waitFor()
  console.log('Locked room rejected a late join')
  for (const p of phones) {
    // The Genie can start ahead. Compare the acknowledged stride before and after reconnect.
    const tag = p.locator('.ar-tag')
    const before = await tag.innerText()
    await p.locator('.ar-hoof').first().click()
    await tag.filter({ hasNotText: before }).waitFor()
    const after = await tag.innerText()
    assert.equal(parseInt(after), parseInt(before) + 1)
    await p.reload()
    await tag.filter({ hasText: after }).waitFor()
  }
  await host.close()
  for (const p of phones)
    await p
      .getByRole('alert')
      .filter({ hasText: /closed/i })
      .waitFor()
  assert.deepEqual(errors, [])
  console.log('Passed · QR link, private phone controls, lock, mid-race rejoin and host shutdown')
} finally {
  await browser.close()
  await server?.close()
}
