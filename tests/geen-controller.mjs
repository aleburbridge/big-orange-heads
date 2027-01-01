import assert from 'node:assert/strict'

export async function checkGeen(page, { send, inputs }, state, sizes) {
  for (const mode of ['queen', 'worker', 'grounded', 'winged']) {
    const winged = mode === 'winged'
    const genie = mode === 'queen' || mode === 'grounded'
    const flies = mode === 'queen' || winged
    const primary = winged ? 'Throw' : genie ? 'Dash' : 'Jump'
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
      winged,
      carrying: !genie,
      flight: winged ? 0.6 : 0,
      dash: 0,
      charges: genie ? 1 : 0,
      capacity: genie ? 1 : 0,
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
          filled: [3],
          goal: 5,
          twist: mode === 'grounded' || winged ? 'grounded' : 'bombs',
          genieMask: 'cat',
          berries: [{ x: 13, y: 8, vx: 4, vy: 0 }],
          bombs: [{ x: 20, y: 12, vx: 0, vy: 1, fuse: 30 }],
          blasts: [],
          epoch,
          tick,
          players: [
            { ...me, ...changes },
            { ...me, x: 18, y: 5, genie: !genie, winged: false },
            { ...me, x: 22, y: 6, genie: false, winged: false },
          ],
        },
      })
    update(1, 5)
    const pad = page.locator('.geen-pad')
    const stick = pad.locator('.geen-stick')
    const act = pad.getByRole('button', { name: primary })
    await act.waitFor()
    assert.equal(await pad.locator('button').count(), flies ? 2 : 3)
    assert.equal(await pad.locator('progress').isVisible(), winged)
    assert.doesNotMatch(await pad.locator('.geen-hud').innerText(), /worker|queen/i)
    if (genie) assert.equal(await pad.locator('.geen-status').textContent(), '')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const canvas = pad.locator('.geen-monitor')
      await page.waitForFunction(() => {
        const field = document.querySelector('.geen-monitor')
        return (
          field &&
          field.width === 640 &&
          field.height === 360 &&
          getComputedStyle(field).objectFit === 'contain' &&
          field.getContext('2d').getImageData(12, 12, 1, 1).data[3] === 255
        )
      })
      assert.deepEqual(await canvas.boundingBox(), { x: 0, y: 0, width, height })
      assert.deepEqual(await stick.boundingBox(), { x: 0, y: 0, width: width / 2, height })
      const zone = pad.locator('.geen-zone')
      assert.deepEqual(await zone.boundingBox(), { x: width / 2, y: 0, width: width / 2, height })
      assert.equal(await zone.getAttribute('aria-label'), flies ? primary : 'Jump')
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
      if (width === 320) await page.screenshot({ path: 'test-results/' + roundId + '-' + width + '.png' })
    }
    // Keep one pointer on the stick while a different pointer presses the action.
    const box = await stick.boundingBox()
    const x = box.width - 18
    await page.mouse.move(x, 100)
    await page.mouse.down()
    await page.mouse.move(x + 48, 60)
    update(7, 5)
    await page.waitForTimeout(60)
    if (mode === 'grounded') await pad.getByRole('button', { name: 'Jump' }).tap()
    await act.tap()
    if (mode === 'worker') await pad.getByRole('button', { name: 'Throw' }).tap()
    await page.mouse.move(x - 48, 60)
    await page.mouse.up()
    const data = () =>
      inputs.filter((msg) => msg.type === 'control' && msg.roundId === roundId).map((msg) => msg.data)
    await page.waitForTimeout(60)
    const commands = data().filter((input) => input.action)
    assert.ok(data().filter((input) => !input.action && input.x > 0.6).length >= 2)
    assert.deepEqual(
      commands.map((c) => c.action),
      flies ? [primary.toLowerCase()] : genie ? ['jump', 'dash'] : ['jump', 'throw'],
    )
    assert.ok(commands.every((c) => c.epoch === 5 && c.x > 0.6 && (flies ? c.y < -0.4 : c.y === 0)))
    assert.ok(data().some((c) => c.x < -0.6))
    assert.equal(data().at(-1).x, 0)
    assert.ok(await pad.locator('.geen-ring').isHidden())
    // Two simultaneous touch contacts, including a press away from the Dash disc.
    const client = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
    const steer = { id: 1, x: 105, y: 195 }
    await touch('touchStart', { id: 1, x: 75, y: 220 })
    await touch('touchMove', steer)
    await touch('touchStart', steer, { id: 2, x: 360, y: 182 })
    const held = pad.locator('.geen-zone.held')
    await held.waitFor()
    assert.deepEqual(
      await held.evaluate((zone) => [
        getComputedStyle(zone).backgroundColor,
        getComputedStyle(zone, '::before').content,
        getComputedStyle(zone).outlineStyle,
      ]),
      ['rgba(0, 0, 0, 0)', 'none', 'none'],
    )
    if (mode === 'worker') await page.screenshot({ path: 'test-results/' + roundId + '-held.png' })
    await touch('touchCancel')
    await client.detach()
    await pad.locator('.geen-ring').waitFor({ state: 'hidden' })
    await page.waitForTimeout(60)
    const pressed = data()
      .filter((input) => input.action)
      .at(-1)
    assert.equal(pressed.action, flies ? primary.toLowerCase() : 'jump')
    assert.ok(pressed.x > 0.65 && (flies ? pressed.y < -0.4 : pressed.y === 0))
    assert.equal(data().at(-1).x, 0)
    if (!flies) assert.equal(data().at(-1).jumpHeld, false)
    if (!genie) {
      if (winged) {
        assert.equal(commands[0].jumpHeld, undefined)
        update(8, 5, { flight: 0 })
        await pad.getByText('Land to recharge').waitFor()
      } else assert.ok(commands[0].jumpHeld && !commands[1].jumpHeld)
      update(10, 6, { out: 300, carrying: false })
      await pad.getByText('Back in 5s').waitFor()
      assert.ok(await act.isDisabled())
      update(11, 7, { carrying: false })
      update(12, 6, { out: 300 })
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
    assert.equal(last.action, primary.toLowerCase())
    assert.ok(data().every((c, i, list) => !i || c.seq > list[i - 1].seq))
    if (genie) {
      update(13, 5, { capacity: 2, charges: 1, dash: 5, cooldown: 15 })
      await pad.getByRole('button', { name: 'Dash, 1 of 2 charges' }).waitFor()
      assert.equal(await act.locator('.geen-disc').textContent(), 'Dash 1')
      assert.doesNotMatch(await act.getAttribute('class'), /waiting/)
      update(16, 5, { capacity: 2, charges: 0, cooldown: 12 })
      await pad.locator('.geen-dash.waiting').waitFor()
      assert.equal(await act.locator('.geen-disc').textContent(), 'Dash 0')
    }
  }
}
