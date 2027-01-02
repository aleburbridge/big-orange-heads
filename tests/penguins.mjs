import { strict as assert } from 'node:assert'

export async function checkPenguins(demo, origin, pad, ready) {
  await demo.goto(new URL('?demo=penguins', origin).href)
  await demo.locator('.stage-showdownReady h1').filter({ hasText: 'Penguin’s Arena' }).waitFor()
  const seat = demo.locator('.demo-phone select')
  assert.equal(await seat.inputValue(), 'demo-1')
  await seat.selectOption('demo-0')
  await pad.locator('.phone-bar .role').filter({ hasText: 'Spectating' }).waitFor()
  await pad.locator('.rotate-phone').waitFor({ state: 'detached' })
  await ready.click()
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.clock.fastForward(1900)
  await demo.locator('.cue-countdown').waitFor()
  await demo.clock.fastForward(5100)
  await pad.locator('.penguin-spectator .penguin-eyes[data-view="overhead-3d"]').waitFor()
  assert.equal(await pad.locator('.penguin-stick, .penguin-power').count(), 0)
  const field = demo.locator('.game-screen .penguin-field[data-view="overhead-3d"]')
  await field.waitFor()
  assert.match(await field.getAttribute('aria-label'), /Overhead · 3 penguins/)
  await demo.screenshot({ path: 'test-results/penguins-spectator.png' })
  await demo.clock.fastForward(93000)
  await demo.locator('.cue-result').waitFor()
  const result = await pad.locator('.cue-result strong').textContent()
  assert.match(result, /^(Peaches|Olive|Pip) wins!$/)
  await demo.clock.fastForward(5100)
  await demo.locator('[data-flight="return"]').waitFor()
  await demo.clock.fastForward(1900)
  const handoff = demo.locator('.round-palace:not([data-flight]) .stage-handoff h1')
  await handoff.waitFor()
  assert.equal(await handoff.textContent(), result.split(' ')[0])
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
    // Release Aim while Move is still held. Rotation must release the remaining thumb.
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [touches[1]] })
    await page.waitForFunction(() => {
      const [move, aim] = document.querySelectorAll('.penguin-grip')
      return !!move.style.transform && !aim.style.transform
    })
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
