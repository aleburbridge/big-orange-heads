import { strict as assert } from 'node:assert'
export async function checkDemo(host, shot) {
  const room = await host.locator('.join-address').textContent()
  const playDemo = host.getByRole('button', { name: 'Play demo' })
  const hit = await playDemo.boundingBox()
  const label = playDemo.locator('span')
  const icon = playDemo.locator('svg')
  const labelY = (await label.boundingBox()).y
  const iconY = (await icon.boundingBox()).y
  await playDemo.hover()
  await playDemo.evaluate(async (button) => {
    await Promise.all(button.getAnimations({ subtree: true }).map((motion) => motion.finished))
  })
  assert.deepEqual(await playDemo.boundingBox(), hit)
  assert.equal((await label.boundingBox()).y, labelY - 2)
  assert.equal((await icon.boundingBox()).y, iconY - 2)
  const [demo] = await Promise.all([host.context().waitForEvent('page'), playDemo.click()])
  const errors = []
  demo.on('pageerror', (e) => errors.push(String(e)))
  demo.setDefaultTimeout(14000)
  await demo.setViewportSize({ width: 1280, height: 720 })
  const pad = demo.frameLocator('iframe[title="Demo controller"]')
  const ready = pad.locator('.ready-cta:enabled')
  const play = async () => {
    await Promise.all([
      demo.locator('[data-flight="enter"]').waitFor(),
      demo.locator('.cue-countdown canvas.round-count').waitFor(),
      pad.locator('.cue-countdown canvas.round-count').waitFor(),
      pad.locator('.phone-root[inert]').waitFor({ state: 'attached' }),
      ready.click(),
    ])
    await demo.locator('.cue-countdown').waitFor({ state: 'detached' })
    await demo.locator('.game-screen:visible').waitFor()
    await pad.locator('.ready-cta').waitFor({ state: 'detached' })
    assert.equal(await demo.locator('.scores').count(), 0)
    assert.equal(await pad.locator('.phone-title').count(), 0)
    assert.equal(await pad.locator('.phone-bar .role .stat-icon').count(), 0)
  }
  try {
    await ready.waitFor()
    // The demo phone lives in a different document from the host.
    for (const label of [demo.locator('.room-mark'), pad.locator('.phone-bar strong')]) {
      const gestures = await label.evaluate((el) => {
        const allowed = (type, button = 0) =>
          el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button }))
        return [
          getComputedStyle(el).userSelect,
          allowed('contextmenu', 2),
          allowed('mousedown', 1),
          allowed('dragstart'),
          allowed('mousedown'),
        ]
      })
      assert.deepEqual(gestures, ['none', false, false, false, true])
    }
    await demo.getByRole('button', { name: 'New demo' }).click()
    assert.equal(await demo.locator('.demo-games button').count(), 7)
    await demo.getByText('Full reign', { exact: true }).click()
    await pad.locator('.pick').first().waitFor()
    assert.equal(await pad.locator('.pick').count(), 4)
    await shot(demo, 'game-choice')
    for (const name of ['Horse Race', 'Sprint']) {
      await pad.locator('.pick').filter({ hasText: name }).click()
      await pad.locator('.choices .action').click()
    }
    await ready.waitFor()
    await demo.locator('.stage-ready .perk').filter({ hasText: 'Sprint' }).waitFor()
    await shot(demo, 'sprint-ready')
    await play()
    await pad.locator('.ar-hoof').first().click()
    await demo.locator('.ar-broadcast').waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await demo.close()
  }
  assert.equal(await host.locator('.join-address').textContent(), room)
}
export function waitForIsland(page) {
  return page.waitForFunction(() => {
    const canvas = document.querySelector('.showdown-arena')
    if (!canvas) return false
    const [r, g, b, a] = canvas.getContext('2d').getImageData(10, 10, 1, 1).data
    return a === 255 && b > g && b > r
  })
}
