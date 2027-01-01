import { strict as assert } from 'node:assert'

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
