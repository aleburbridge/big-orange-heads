import assert from 'node:assert/strict'

export async function checkTemple(page, phone, human) {
  const runners = page.locator('.temple-seat')
  assert.equal(await runners.count(), 3)
  assert.deepEqual(await runners.locator('header strong').allTextContents(), ['Peaches', 'Olive', 'Pip'])
  if (human) {
    // Focus during the intro and catch the first running frame. The first
    // volley can leave the runner recovering by the next locator poll.
    await phone.locator('.temple-pad').focus()
    await page.waitForFunction(() =>
      document.querySelector('iframe').contentDocument.querySelector('.temple-pad[aria-label*="Running"]'),
    )
    await page.keyboard.press('ArrowDown')
    await phone.locator('.temple-pad[aria-label*="Rolling"]').waitFor()
    return
  }
  const buttons = phone.locator('.temple-targets button')
  assert.deepEqual(await buttons.allTextContents(), ['Left', 'Center', 'Right'])
  assert.equal(await phone.locator('.temple-field progress').count(), 3)
  const target = buttons.first()
  await target.click()
  await page.locator('.temple-seat[aria-label*="Anvil in left lane"]').nth(2).waitFor()
  await phone
    .locator('.temple-targets h2')
    .filter({ hasText: /Anvil in/ })
    .waitFor()
  assert.equal(await phone.locator('.temple-targets button:disabled').count(), 3)
  assert.equal(await phone.locator('.temple-lanes .dropping').textContent(), 'Left')
  await page.screenshot({ path: 'test-results/temple-attack.png' })
}

export async function checkTempleLanes(page, { send, inputs }, state, sizes) {
  const roundId = 'temple-lanes'
  const match = { ...state, game: 'templeRun', phase: 'showdown', roundId }
  send(match)
  const runners = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    name: 'Runner ' + i,
    distance: i * 22,
    lane: (i % 3) - 1,
  }))
  const update = (data) =>
    send({
      type: 'control',
      roundId,
      data: { runners, epoch: 4, tick: 480, cooldown: 0, finished: false, ...data },
    })
  update({ cooldown: 1 })
  const buttons = page.locator('.temple-lanes button')
  await buttons.first().waitFor()
  assert.equal(await page.locator('.temple-field progress').count(), 7)
  assert.equal(await page.locator('.temple-field progress:indeterminate').count(), 0)
  assert.ok(await buttons.first().isDisabled())
  update({ tick: 540 })
  await page.locator('.temple-lanes button:enabled').first().waitFor()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const boxes = await buttons.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON()),
    )
    assert.equal(boxes.length, 3)
    for (const [i, box] of boxes.entries()) {
      assert.ok(
        box.width >= 44 &&
          box.height >= 44 &&
          box.top >= 0 &&
          box.bottom <= height &&
          box.left >= 0 &&
          box.right <= width,
        JSON.stringify(box),
      )
      if (i) assert.ok(box.left > boxes[i - 1].right)
    }
    await page.screenshot({ path: 'test-results/temple-lanes-' + width + '.png' })
  }
  await buttons.nth(1).tap()
  update({ tick: 544, cooldown: 8, dropping: 0 })
  update({ tick: 544 })
  update({ tick: 543 })
  await page.locator('.temple-lanes button.dropping:disabled').waitFor()
  assert.equal(await page.locator('.temple-lanes button.dropping').textContent(), 'Center')
  assert.deepEqual(
    inputs.filter((i) => i.roundId === roundId && i.type === 'control').map((i) => i.data),
    [{ epoch: 4, seq: 1, lane: 0 }],
  )
  send({ ...match, paused: true })
  update({ tick: 1020, epoch: 5 })
  await page.locator('.paused').waitFor()
  assert.equal(await page.locator('.temple-lanes button:disabled').count(), 3)
  send(match)
  await page.locator('.temple-lanes button:enabled').first().waitFor()
  update({ tick: 1021, epoch: 5, finished: true })
  await page.getByText('Race over', { exact: true }).waitFor()
  assert.equal(await page.locator('.temple-lanes button:disabled').count(), 3)
  await checkTempleGhosts(page, send, match, inputs)
}

async function checkTempleGhosts(page, send, match, inputs) {
  const roundId = 'temple-ghosts'
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  send({ ...match, roundId, genie: 'grant' })
  const pose = { distance: 21, x: -1, lane: -1, speed: 0, jump: 0, roll: 0, recovering: 0 }
  const ghost = { ...pose, distance: 23, x: 1, lane: 1 }
  const render = (xp, ghosts, anvil) =>
    send({
      type: 'control',
      roundId,
      data: { ...pose, epoch: 0, tick: 500 + xp, seed: 2, collected: [], reach: 0.3, xp, ghosts, anvil },
    })
  // Hold the camera fixed. The XP label confirms delivery, outside the sampled crop.
  const pad = page.locator('.temple-pad')
  async function sample(xp, ghosts) {
    render(xp, ghosts)
    await page.locator(`.temple-pad[aria-label*="${xp} XP"]`).waitFor()
    return pad.evaluate(async (canvas) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const crop = document.createElement('canvas')
      crop.width = 220
      crop.height = 440
      crop.getContext('2d').drawImage(canvas, -260, -220)
      return crop.toDataURL()
    })
  }
  render(0, [])
  await pad.waitFor()
  await page.evaluate(async () => {
    const cat = new Image()
    cat.src = '/assets/sprites/temple/cat-poses.webp'
    await cat.decode()
  })
  const empty = await sample(1, [])
  const single = await sample(2, [ghost])
  const stacked = await sample(3, [ghost, ghost])
  assert.ok(empty !== single, 'The other lane should contain a ghost')
  assert.ok(single === stacked, 'Stacked ghosts should have identical pixels to one ghost')
  await page.screenshot({ path: 'test-results/temple-ghosts.png' })
  render(4, [ghost], { lane: 1, impact: 594 })
  render(4, [ghost])
  await page.locator('.temple-pad[aria-label*="Anvil in right lane"]').waitFor()

  // A lost drag cannot turn into a swipe. Crossing the threshold and lifting
  // the same finger must still send just one action.
  const { x, y, width, height } = await pad.boundingBox()
  const cx = x + width / 2
  const cy = y + height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.mouse.move(cx - 50, cy)
  await page.mouse.up()
  await page.mouse.down()
  await page.mouse.move(cx, cy, { steps: 3 })
  await page.mouse.up()
  await page.keyboard.press('ArrowDown')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(
    inputs.filter((i) => i.roundId === roundId && i.type === 'control').map((i) => i.data.swipe),
    ['right', 'down'],
  )
}
