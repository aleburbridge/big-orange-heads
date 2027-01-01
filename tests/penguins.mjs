import { strict as assert } from 'node:assert'

export async function checkPenguins(host, phones, shot) {
  const [human, genie] = phones
  const eyes = human.locator('.penguin-eyes')
  // Reload can end before the gesture returns on a slow renderer.
  const reloading = (phone) => phone.getByRole('status').filter({ hasText: 'Reloading…' }).waitFor()
  const field = host.locator('.penguin-field[data-view="overhead-3d"]')
  await field.waitFor()
  // Read the visible text separately from the status kept for screen readers.
  const labels = await field.evaluate(async (canvas) => {
    const ctx = canvas.getContext('2d')
    const fill = ctx.fillText
    const text = []
    ctx.fillText = function (label, ...args) {
      text.push(label)
      fill.call(this, label, ...args)
    }
    await new Promise(requestAnimationFrame)
    ctx.fillText = fill
    return text
  })
  assert.ok(labels.some((text) => text.includes('◆')))
  assert.ok(labels.every((text) => !/×|\d+s\b|humans?/i.test(text)))
  assert.match(await field.getAttribute('aria-label'), /Overhead.*humans.*push/)
  await human.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
  for (const phone of [human, genie]) {
    assert.deepEqual(
      await phone
        .getByRole('button')
        .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))),
      ['Move', 'Aim & throw'],
    )
    assert.equal(await phone.locator('.penguin-eyes').getAttribute('aria-label'), 'First person')
  }
  assert.equal(await human.evaluate(() => !!document.fullscreenElement), false)
  await human.emulateMedia({ reducedMotion: 'reduce' })
  const sticks = human.locator('.penguin-stick')
  const session = await human.context().newCDPSession(human)
  async function rotate(width, height) {
    await human.setViewportSize({ width, height })
    assert.deepEqual(await eyes.boundingBox(), { x: 0, y: 0, width, height })
    assert.deepEqual(await eyes.evaluate((c) => [c.clientWidth, c.clientHeight]), [568, 320])
  }
  try {
    await rotate(320, 568)
    const boxes = await Promise.all([sticks.first().boundingBox(), sticks.last().boundingBox()])
    const touches = boxes.map((b, id) => {
      assert(b.width >= 44 && b.y + b.height < 568)
      return { id, x: b.x + b.width * 0.5, y: b.y + b.height * (id ? 0.55 : 0.33) }
    })
    const offsets = () =>
      human
        .locator('.penguin-grip')
        .evaluateAll((elements) =>
          elements.map((e) => (e.style.transform ? new DOMMatrix(e.style.transform).m41 : null)),
        )
    async function fire() {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches })
      const grips = await offsets()
      assert(grips[0] < 0 && grips[1] > 0)
      // Release Aim and recenter Move before the screenshot. Holding either
      // across a slow frame can knock the Genie out or walk us off the ice.
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [touches[1]] })
      const center = { ...touches[0], y: boxes[0].y + boxes[0].height / 2 }
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [center] })
    }
    await Promise.all([reloading(human), fire()])
    // The left thumb is still down at rest. Rotation must release it.
    assert.deepEqual(await offsets(), [0, null])
    await shot(human, 'penguins-small')
    await rotate(568, 320)
    await human.waitForFunction(() =>
      [...document.querySelectorAll('.penguin-grip')].every((g) => !g.style.transform),
    )
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await shot(human, 'penguins-landscape')
  } finally {
    await session.detach()
  }
  const url = human.url()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await human.goto(url)
  await host.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
  await human.emulateMedia({ reducedMotion: 'no-preference' })
  await human.setViewportSize({ width: 390, height: 844 })
  await human.getByLabel('Move').click()
  assert.equal(await human.evaluate(() => !!document.fullscreenElement), false)
  await shot(host, 'penguins-host')
  await shot(genie, 'penguins-genie')
  // The original Big Bomb is just behind the Genie on the way to the north rim.
  await genie.keyboard.down('s')
  await genie.getByText('Big Bomb equipped', { exact: true }).waitFor({ state: 'attached' })
  await genie.keyboard.up('s')
  await shot(genie, 'penguins-bomb')
  await genie.getByLabel('Aim & throw').click()
  const power = genie.getByRole('button', { name: 'Use Big Bomb' })
  await power.click()
  // Leave the pickup before it respawns. A slow renderer can otherwise miss
  // the interval between firing and collecting the next bomb on the same spot.
  await genie.keyboard.down('s')
  await power.waitFor({ state: 'hidden' })
  assert.equal(await genie.evaluate(() => !!document.fullscreenElement), false)
  // The Genie backs over the north rim. The result locks on both phones.
  await human.getByText('Humans win', { exact: true }).waitFor()
  await genie.keyboard.up('s')
  await genie.getByText('Humans win', { exact: true }).waitFor()
  await host.locator('.penguin-field[data-view="overhead-3d"][aria-label="Humans win"]').waitFor()
  await shot(host, 'penguins-finish')
  await eyes.waitFor({ state: 'detached' })
  await human.waitForFunction(() => !document.fullscreenElement)
}

// Press both sticks in portrait. Rotating the phone must release both thumbs.
export async function checkPenguinSticks(page) {
  const eyes = page.locator('.penguin-eyes')
  const sticks = page.locator('.penguin-stick')
  const boxes = await Promise.all([sticks.first().boundingBox(), sticks.last().boundingBox()])
  const touches = boxes.map((box, id) => {
    assert(box.width >= 44 && box.y + box.height < 568)
    return { id, x: box.x + box.width / 2, y: box.y + box.height * (id ? 0.55 : 0.33) }
  })
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches })
    const offsets = await page
      .locator('.penguin-grip')
      .evaluateAll((grips) => grips.map((grip) => new DOMMatrix(grip.style.transform).m41))
    assert(offsets[0] < 0 && offsets[1] > 0)
    await page.setViewportSize({ width: 568, height: 320 })
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.penguin-grip')].every((g) => !g.style.transform),
    )
    assert.deepEqual(await eyes.boundingBox(), { x: 0, y: 0, width: 568, height: 320 })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } finally {
    await session.detach()
    await page.setViewportSize({ width: 320, height: 568 })
  }
}
