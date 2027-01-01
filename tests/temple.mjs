import { strict as assert } from 'node:assert'

// Exercise touch movement and pointer capture in Chromium, including a long drag
// that crosses the gesture threshold several times but must only move one lane.
async function swipe(phone, dx, dy) {
  const pad = phone.locator('.temple-pad')
  const box = await pad.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const session = await phone.context().newCDPSession(phone)
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let n = 1; n <= 4; n++) {
      const point = { x: x + (n * dx) / 4, y: y + (n * dy) / 4 }
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } finally {
    await session.detach()
  }
}

// The opening hit lasts less than a second. Check each frame so a busy browser
// cannot skip that recovery and wait until the runner is on a later bridge.
export async function waitForRecovery(page, selector = '.temple-pad') {
  await page.waitForFunction((s) => / · (Hit by|Fell)/.test(document.querySelector(s)?.ariaLabel), selector)
  await page.waitForFunction((s) => document.querySelector(s)?.ariaLabel?.endsWith(' · Running'), selector)
}

export async function checkTemple(host, phones, shot) {
  const human = phones[0]
  const genie = phones.at(-1)
  await human.setViewportSize({ width: 320, height: 568 })
  await human.emulateMedia({ reducedMotion: 'reduce' })
  await Promise.all(phones.map((phone) => phone.locator('.temple-pad').waitFor()))
  const seats = host.locator('.temple-seat')
  const fields = await seats
    .locator('.temple-view')
    .evaluateAll((views) => views.map((view) => view.getBoundingClientRect().toJSON()))
  assert.equal(fields.length, phones.length)
  for (const field of fields) {
    assert.ok(field.width > 0 && field.height > 0 && field.y >= 0 && field.x >= 0)
    assert.ok(field.y + field.height <= host.viewportSize().height + 1)
    assert.ok(field.x + field.width <= host.viewportSize().width + 1)
  }
  // Miss the opening volley deliberately. Swipe after both runners regain control
  // so the slower of the eight browsers cannot send a move during recovery.
  await Promise.all([waitForRecovery(human), waitForRecovery(genie)])
  await Promise.all([swipe(human, -90, 0), swipe(genie, 90, 0)])
  await host.locator('.temple-seat[aria-label*="Peaches"][aria-label*="Left"]').waitFor()
  await host
    .locator('.temple-seat[aria-label*="Player 8"][aria-label*="Genie"][aria-label*="Right"]')
    .waitFor()
  await human.locator('.temple-pad[aria-label*="Left"]').waitFor()
  await genie.locator('.temple-pad[aria-label*="Right"]').waitFor()
  await Promise.all([shot(host, 'temple-eight'), shot(human, 'temple-small'), shot(genie, 'temple-genie')])
  const url = human.url()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await genie.locator('.paused').waitFor()
  await human.goto(url)
  await host.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.temple-pad[aria-label*="Left"]').waitFor()
  // Reconnection can finish just before impact. Wait for the runner to
  // recover from a missed obstacle before making the next swipe.
  await waitForRecovery(human)
  // A narrow bridge can put the runner on either bank during recovery.
  // Choose an inward swipe from the actual landing lane.
  const lane = (await human.locator('.temple-pad').getAttribute('aria-label')).split(' · ')[0]
  const target = lane === 'Center' ? 'Right' : 'Center'
  await swipe(human, lane === 'Right' ? -100 : 100, 0)
  await host.locator(`.temple-seat[aria-label*="Peaches"][aria-label*="${target}"]`).waitFor()
  await human.locator(`.temple-pad[aria-label*="${target}"]`).waitFor()
  await swipe(human, 0, -90)
  await host.locator('.temple-seat[aria-label*="Peaches"][aria-label*="Jumping"]').waitFor()
  await swipe(human, 0, 90)
  await human.locator('.temple-pad[aria-label*="Rolling"]').waitFor()
  await human.setViewportSize({ width: 568, height: 320 })
  await shot(human, 'temple-landscape')
  await host.locator('.temple-seat[aria-label*="Peaches"][aria-label*="Level 1 ·"]').waitFor()
  const meters = host.locator('.temple-xp')
  assert.equal(await meters.count(), phones.length)
  assert.ok(
    await meters.evaluateAll((nodes) =>
      nodes.every((c) => c.clientWidth && c.clientHeight && c.height === 38),
    ),
  )
  assert.ok(await seats.locator('footer').evaluateAll((nodes) => nodes.every((el) => !el.textContent.trim())))
  await shot(host, 'temple-levels')
  // Idle runners miss every jump, including the two-second recovery each time.
  await host.locator('.temple-seat[aria-label*="reached the fish"]').first().waitFor({ timeout: 130000 })
  await human.locator('.temple-pad[aria-label*="reached the fish"]').waitFor()
  await shot(host, 'temple-finish')
  // The host keeps the runners on screen during the flight back to the palace.
  await host.locator('.round-palace:not([data-flight]) .stage-wish').waitFor()
  await human.locator('.temple-pad').waitFor({ state: 'detached' })
  assert.equal(await seats.count(), 0)
  await human.emulateMedia({ reducedMotion: 'no-preference' })
  await human.setViewportSize({ width: 390, height: 844 })
  console.log('Passed · Temple Run, eight runners, opposite swipes, pause, reconnect and wishes')
}
