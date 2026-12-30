import { strict as assert } from 'node:assert'

export async function checkDemo(host, shot) {
  const room = await host.locator('.join-address').textContent()
  const [demo] = await Promise.all([
    host.context().waitForEvent('page'),
    host.getByRole('button', { name: 'Play demo' }).click(),
  ])
  const errors = []
  demo.on('pageerror', (e) => errors.push(String(e)))
  demo.setDefaultTimeout(14000)
  await demo.setViewportSize({ width: 1280, height: 720 })
  const pad = demo.frameLocator('iframe[title="Demo controller"]')
  const ready = pad.locator('.ready-cta:enabled')
  const play = async () => {
    await ready.click()
    await demo.locator('.game-screen:visible').waitFor()
  }
  const fresh = async (title) => {
    await demo.getByRole('button', { name: 'New demo' }).click()
    await demo.locator('dialog').getByRole('button', { name: title, exact: true }).click()
    await demo.getByRole('heading', { name: title, exact: true }).waitFor()
    await ready.waitFor()
  }
  try {
    await ready.waitFor()
    // Keep the regular host settings intact. Make a copy affordable in round two.
    await demo.route('**/big-orange-heads-options.json', async (route) => {
      const settings = await (await route.fetch()).json()
      settings.startingStats.gold = 500
      settings.popups.chancePerPlayerPercent = 0
      await route.fulfill({ json: settings })
    })
    await demo.reload()
    await ready.waitFor()
    const select = demo.getByRole('combobox')
    const names = ['Grant', 'Peaches', 'Olive', 'Pip']
    assert.deepEqual(await demo.locator('.who b').allTextContents(), names)
    for (const [index, name] of names.entries()) {
      await select.selectOption({ index })
      await pad.locator('.phone-bar strong').filter({ hasText: name }).waitFor()
      await ready.waitFor()
    }
    await demo.locator('.stage-ready .tag').filter({ hasText: '3/4' }).waitFor()
    await shot(demo, 'demo-ready')
    await play()
    await demo.locator('.ar-lane:not(.ar-genie) .ar-distance').first().filter({ hasNotText: /^0$/ }).waitFor()
    await shot(demo, 'demo-race')
    const steps = 24 - Number(await demo.locator('.ar-distance').last().innerText())
    for (let n = 0; n < steps; n++)
      await pad
        .locator('.ar-hoof')
        .nth(n % 2)
        .click()
    await pad.locator('.pick:not(.legendary)').first().click()
    await pad.locator('.choices .action').click()
    await demo.locator('.stage-reveal').waitFor()
    await ready.waitFor()
    assert.match(await demo.locator('.room-mark').innerText(), /Round 2/i)
    await pad.locator('.shop-link').waitFor()
    await select.selectOption({ index: 0 })
    await pad.locator('.phone-bar strong').filter({ hasText: 'Grant' }).waitFor()
    await select.selectOption({ index: 3 })
    await pad.locator('.phone-bar strong').filter({ hasText: 'Pip' }).waitFor()
    await pad.locator('.shop-link').click()
    await pad.locator('.copy-wish').first().click()
    await pad.getByRole('button', { name: /Confirm · 500 gold/ }).click()
    await pad.locator('.copy-wish').waitFor({ state: 'detached' })
    await pad.getByLabel('Close', { exact: true }).click()
    await select.selectOption({ index: 0 })
    await select.selectOption({ index: 3 })
    assert.equal(await pad.locator('.shop-link').count(), 0)
    assert.equal(await host.locator('.join-address').textContent(), room)
    assert.equal(await host.locator('.seated').count(), 0)
    console.log('Passed · four test players, race, wishes, bot voting and lobby isolation')
    for (const title of ['Pachinko', 'Phone Throw', 'Don’t Spill', 'Punching', 'Async Chess']) {
      await fresh(title)
      await play()
      if (title === 'Pachinko') {
        for (let i = 0; i < 3; i++) await pad.locator('.ar-touch').click()
      } else if (title === 'Phone Throw') {
        const launch = pad.locator('.mo-launch')
        await launch.click()
        const b = await launch.boundingBox()
        await demo.mouse.move(b.x + 50, b.y + b.height - 15)
        await demo.mouse.down()
        await demo.mouse.move(b.x + 50, b.y + 15, { steps: 3 })
        await demo.mouse.up()
        await pad.locator('.mo-launch:disabled').waitFor()
      } else if (title === 'Async Chess') {
        await demo.locator('.ar-chess .ar-last').first().waitFor()
      } else {
        await pad.locator(title === 'Punching' ? '.mo-punchpad' : '.mo-balance').click()
      }
      await shot(demo, 'demo-' + title.replace(/[^a-z]/gi, ''))
      await demo.locator('.stage-wish, .stage-reveal').waitFor({ timeout: 32000 })
      console.log('Passed · demo ' + title)
    }
    await demo.goto(new URL('/?demo=nakama', demo.url()).href)
    await demo.locator('.stage-partner').waitFor()
    assert.equal(await pad.locator('.pick').count(), 3)
    await pad.locator('.pick').filter({ hasText: 'Peaches' }).click()
    await shot(demo, 'demo-partner')
    await pad.getByRole('button', { name: /Confirm partner/i }).click()
    await ready.waitFor()
    await pad.getByLabel('My wishes and relics').click()
    await pad.getByText(/Partner: Peaches/).waitFor()
    assert.equal(await pad.locator('.copy-wish').count(), 0)
    await pad.getByLabel('Close', { exact: true }).click()
    await select.selectOption({ index: 1 })
    const cry = pad.locator('.extra-touch')
    const grant = demo.locator('.statblock').first()
    for (let n = 1; n <= 2; n++) {
      await cry.waitFor()
      await cry.press('Space', { delay: 1100 })
      await grant
        .locator('[title=strength] b')
        .filter({ hasText: String(1 + n) })
        .waitFor()
    }
    assert.equal(await grant.locator('[title=iq] b').innerText(), '99')
    console.log('Passed · My Nakama partner choice, no paid copy and two Battle Cry rewards')
    assert.deepEqual(errors, [])
  } finally {
    await demo.close()
  }
}
