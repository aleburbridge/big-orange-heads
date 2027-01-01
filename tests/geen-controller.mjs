import assert from 'node:assert/strict'

export async function checkGeen(page, { send, inputs }, state, sizes) {
  for (const mode of ['queen', 'worker', 'grounded']) {
    const genie = mode !== 'worker'
    const flies = mode === 'queen'
    const roundId = 'geen-' + mode
    const match = { ...state, game: 'geen', roundId, genie: genie ? 'pip' : 'grant', genieMask: 'cat' }
    send(match)
    const me = {
      x: 15,
      y: 7,
      vx: 1,
      vy: 0,
      size: 1,
      facing: 1,
      genie,
      carrying: !genie,
      flight: 0.6,
      dash: 0,
      cooldown: 0,
      out: 0,
      protection: 0,
    }
    const update = (tick, epoch, changes = {}) =>
      send({
        type: 'control',
        roundId,
        data: {
          self: 0,
          score: 1,
          goal: 5,
          twist: mode === 'grounded' ? 'grounded' : 'bombs',
          genieMask: 'cat',
          berries: [{ x: 13, y: 8, vx: 4, vy: 0 }],
          bombs: [{ x: 20, y: 12, vx: 0, vy: 1, fuse: 30 }],
          blasts: [],
          epoch,
          tick,
          players: [
            { ...me, ...changes },
            { ...me, x: 18, y: 5, genie: !genie },
            { ...me, x: 22, y: 6, genie: false },
          ],
        },
      })
    update(1, 5)
    const pad = page.locator('.geen-pad')
    const stick = pad.locator('.geen-stick')
    const act = pad.getByRole('button', { name: genie ? 'Dash' : 'Jump' })
    await act.waitFor()
    assert.equal(await pad.locator('button').count(), flies ? 2 : 3)
    assert.equal(await pad.locator('progress').isVisible(), flies)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const canvas = pad.locator('.geen-monitor')
      await page.waitForFunction(() => {
        const field = document.querySelector('.geen-monitor')
        return (
          field &&
          field.width === 1920 &&
          field.height === 1080 &&
          getComputedStyle(field).objectFit === 'contain' &&
          field.getContext('2d').getImageData(12, 12, 1, 1).data[3] === 255
        )
      })
      assert.deepEqual(await canvas.boundingBox(), { x: 0, y: 0, width, height })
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
    if (mode === 'grounded') await pad.getByRole('button', { name: 'Jump' }).tap()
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
      flies ? ['dash'] : genie ? ['jump', 'dash'] : ['jump', 'throw'],
    )
    assert.ok(commands.every((c) => c.epoch === 5 && c.x > 0.6 && (flies ? c.y < -0.4 : c.y === 0)))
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
    if (mode === 'grounded') {
      assert.ok(commands[0].jumpHeld && !commands[1].jumpHeld)
      await page.keyboard.press('KeyW')
      await page.waitForTimeout(60)
      assert.equal(
        data()
          .filter((c) => c.action)
          .at(-1).action,
        'jump',
      )
      assert.equal(data().at(-1).jumpHeld, false)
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
