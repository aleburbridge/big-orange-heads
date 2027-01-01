import assert from 'node:assert/strict'

export async function checkGeen(page, { send, inputs }, state, sizes) {
  for (const genie of [true, false]) {
    const roundId = genie ? 'geen-queen' : 'geen-worker'
    const match = { ...state, game: 'geen', roundId, genie: genie ? 'pip' : 'grant', genieMask: 'cat' }
    send(match)
    const me = { genie, carrying: !genie, flight: 0.6, dash: 0, cooldown: 0, out: 0, protection: 0 }
    const update = (tick, epoch, changes = {}) =>
      send({
        type: 'control',
        roundId,
        data: {
          self: 0,
          score: 1,
          goal: 4,
          epoch,
          tick,
          players: [{ ...me, ...changes }, { genie: !genie }, { genie: false }],
        },
      })
    update(1, 5)
    const pad = page.locator('.geen-pad')
    const stick = pad.locator('.geen-stick')
    const act = pad.getByRole('button', { name: genie ? 'Dash' : 'Jump' })
    await act.waitFor()
    assert.equal(await pad.locator('button').count(), genie ? 2 : 3)
    assert.equal(await pad.locator('progress').isVisible(), genie)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const b of await pad.locator('button').all()) {
        const r = await b.boundingBox()
        assert.ok(
          r.width >= 44 &&
            r.height >= 44 &&
            r.x >= 0 &&
            r.y >= 0 &&
            r.x + r.width <= width + 1 &&
            r.y + r.height <= height + 1,
          JSON.stringify(r),
        )
      }
      if (width === 320 || width === 568)
        await page.screenshot({ path: 'test-results/' + roundId + '-' + width + '.png' })
    }
    // Keep one pointer on the stick while a different pointer presses the action.
    const box = await stick.boundingBox()
    await page.mouse.move(box.x + box.width * 0.84, box.y + box.height * 0.23)
    await page.mouse.down()
    update(7, 5)
    await page.waitForFunction(() => document.querySelector('.geen-grip').style.translate !== '')
    await act.tap()
    if (!genie) await pad.getByRole('button', { name: 'Throw' }).tap()
    await page.mouse.up()
    const data = () =>
      inputs.filter((msg) => msg.type === 'control' && msg.roundId === roundId).map((msg) => msg.data)
    await page.waitForTimeout(60)
    const commands = data().filter((input) => input.action)
    assert.ok(data().filter((input) => !input.action && input.x > 0.6).length >= 2)
    assert.deepEqual(
      commands.map((c) => c.action),
      genie ? ['dash'] : ['jump', 'throw'],
    )
    assert.ok(commands.every((c) => c.epoch === 5 && c.x > 0.6 && (genie ? c.y < -0.4 : c.y === 0)))
    assert.equal(data().at(-1).x, 0)
    if (!genie) {
      assert.ok(commands[0].jumpHeld && !commands[1].jumpHeld)
      update(10, 6, { out: 420, carrying: false })
      await pad.getByText('Back in 7s').waitFor()
      assert.ok(await act.isDisabled())
      update(11, 7, { carrying: false })
      update(12, 6, { out: 420 })
      await pad.getByText('Find a berry').waitFor()
      assert.ok(await act.isEnabled())
    }
    await page.keyboard.down('ArrowLeft')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.keyboard.press('Space')
    await page.keyboard.up('ArrowLeft')
    await page.waitForTimeout(60)
    const last = data()
      .filter((d) => d.action)
      .at(-1)
    assert.equal(last.epoch, genie ? 5 : 7)
    assert.equal(last.x, 0)
    assert.ok(data().every((c, i, list) => !i || c.seq > list[i - 1].seq))
  }
}
