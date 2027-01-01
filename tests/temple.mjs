import { strict as assert } from 'node:assert'

// Exercise touch movement and pointer capture in Chromium, including a long drag
// that crosses the gesture threshold several times but must only move one lane.
async function swipe(phone, direction) {
  const pad = phone.locator('.temple-pad')
  const box = await pad.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const session = await phone.context().newCDPSession(phone)
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    // Hold a thumb down while waiting for the opening hit or the next landing.
    // The first move crosses the gesture threshold as soon as play resumes.
    const opening = direction === 'left' || direction === 'right'
    const label = await waitForRecovery(phone, '.temple-pad', !opening)
    const lane = label.split(' · ')[0]
    const [dx, dy] = {
      left: [-90, 0],
      right: [90, 0],
      inward: [lane === 'Right' ? -90 : 90, 0],
      up: [0, -90],
      down: [0, 90],
    }[direction]
    const steps = dx ? 3 : 1
    for (let n = 1; n <= steps; n++) {
      const point = { x: x + (n * dx) / steps, y: y + (n * dy) / steps }
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    return lane
  } finally {
    await session.detach()
  }
}

// The opening hit lasts less than a second. Check each frame so a busy browser
// cannot skip that recovery and wait until the runner is on a later bridge.
export async function waitForRecovery(page, selector = '.temple-pad', landing = false) {
  await page.waitForFunction(
    ([s, landing]) => {
      const label = document.querySelector(s)?.ariaLabel
      return landing ? / · (Respawning|Landing soon)$/.test(label) : / · (Hit by|Fell)/.test(label)
    },
    [selector, landing],
  )
  const running = await page.waitForFunction((s) => {
    const label = document.querySelector(s)?.ariaLabel
    return label?.endsWith(' · Running') && label
  }, selector)
  return running.jsonValue()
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
  // A fall can move a runner to a bank automatically. Verify both swipes
  // while the players are running, before the first gap.
  await Promise.all([
    swipe(human, 'left'),
    swipe(genie, 'right'),
    host.getByLabel(/Peaches · Left · .*Level 0 · Running/).waitFor(),
    host.getByLabel(/Player 8 · Genie · Right · .*Level 0 · Running/).waitFor(),
    human.getByLabel(/^Left · .*Level 0 · Running/).waitFor(),
    genie.getByLabel(/^Right · .*Level 0 · Running/).waitFor(),
  ])
  await Promise.all([shot(host, 'temple-eight'), shot(human, 'temple-small'), shot(genie, 'temple-genie')])
  const url = human.url()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await genie.locator('.paused').waitFor()
  await human.goto(url)
  await host.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.temple-pad[aria-label*="Left"]').waitFor()
  // A narrow bridge can put the runner on either bank. Start from the
  // lane the phone reported on landing and move exactly one lane.
  const lane = await swipe(human, 'inward')
  const target = lane === 'Center' ? 'Right' : 'Center'
  await host.locator(`.temple-seat[aria-label*="Peaches"][aria-label*="${target}"]`).waitFor()
  await human.locator(`.temple-pad[aria-label*="${target}"]`).waitFor()
  // Jump and roll each last less than a second. Observe them during the swipe.
  await Promise.all([host.getByLabel(/Peaches · .*Jumping/).waitFor(), swipe(human, 'up')])
  await Promise.all([human.locator('.temple-pad[aria-label*="Rolling"]').waitFor(), swipe(human, 'down')])
  await human.setViewportSize({ width: 568, height: 320 })
  await shot(human, 'temple-landscape')
  await host.getByLabel(/Peaches · .*Level [1-9]\d* ·/).waitFor()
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
