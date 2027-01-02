import assert from 'node:assert/strict'

export async function checkMask(face) {
  await face.waitFor()
  await face.page().waitForFunction(
    (canvas) => {
      const { width, height } = canvas
      return canvas.getContext('2d').getImageData(width / 2, height / 2, 1, 1).data[3] === 255
    },
    await face.elementHandle(),
  )
}

export async function checkGenieTiming(parts, count) {
  const rates = await parts.evaluateAll(async (elements) => {
    // An embedded phone can deliver animationstart later than the second frame.
    const deadline = performance.now() + 2000
    while (
      performance.now() < deadline &&
      elements.some((element) => !element.getAnimations()[0]?.effect.getTiming().easing.startsWith('steps('))
    ) {
      await new Promise(requestAnimationFrame)
    }
    return elements.map((element) => {
      const { duration, easing } = element.getAnimations()[0].effect.getTiming()
      const steps = Number(easing.match(/^steps\((\d+)/)?.[1])
      return (steps * 1000) / duration
    })
  })
  assert.deepEqual(rates, Array(count).fill(20), 'Genie animations should run at 20 fps')
}

export async function checkMaskMotion(page) {
  const face = page.locator('.hero .genie-face')
  await checkMask(face)
  const lamp = page.locator('.hero canvas.genie-lamp')
  const parts = page.locator('.hero canvas:not(.genie-lamp)')
  assert.equal(await parts.count(), 5)
  const poses = () =>
    parts.evaluateAll((canvases) =>
      canvases.map((canvas) => {
        const sample = document.createElement('canvas')
        sample.width = 96
        sample.height = 96
        sample.getContext('2d').drawImage(canvas, 0, 0, 96, 96)
        return sample.toDataURL()
      }),
    )
  // The forehead jewel moves with the actual 3D pose, even during a blink.
  const jewel = () =>
    face.evaluate((canvas) => {
      const { width, height } = canvas
      const { data } = canvas.getContext('2d').getImageData(0, 0, width, Math.floor(height / 3))
      let x = 0,
        y = 0,
        count = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 220 && data[i + 3] === 255) {
          x += (i / 4) % width
          y += Math.floor(i / 4 / width)
          count++
        }
      }
      return [x / count / width, y / count / height]
    })
  const { width, height } = page.viewportSize()
  const box = await face.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(400)
  const [centerX, centerY] = await jewel()
  await page.mouse.move(10, 10)
  await page.waitForTimeout(400)
  const [left, up] = await jewel()
  await checkMask(lamp)
  const initial = await poses()
  await page.mouse.move(width - 10, height - 10)
  await page.waitForTimeout(350)
  const moving = await poses()
  assert.ok(
    moving.every((frame, i) => frame !== initial[i]),
    'The mask, hands and smoke should all move',
  )
  await checkGenieTiming(
    page.locator('.hero :is(.genie-point, .genie-palm, .genie-orbit, .genie-lamp, .genie-smoke)'),
    5,
  )
  const drift = await lamp.evaluate((canvas) => {
    const smoke = canvas.parentElement.querySelector('.genie-smoke')
    return [canvas, smoke].map((element) => {
      const [float] = element.getAnimations()
      float.pause()
      float.currentTime = 0
      const start = element.getBoundingClientRect()
      float.currentTime = float.effect.getTiming().duration
      const end = element.getBoundingClientRect()
      float.play()
      return [end.x - start.x, end.y - start.y]
    })
  })
  const [[dx, dy], [smokeX, smokeY]] = drift
  assert.ok(dx > 0 && dy < 0, 'The lamp should drift sideways and rise')
  assert.ok(Math.hypot(dx - smokeX, dy - smokeY) < 0.1, 'Smoke should follow the lamp')
  const [right, down] = await jewel()
  assert.ok(right > left + 0.05 && down > up + 0.02, 'The mask should turn toward the mouse')
  await page.mouse.move(-1, -1)
  await page.waitForTimeout(400)
  const [x, y] = await jewel()
  assert.ok(
    Math.hypot(x - centerX, y - centerY) < 0.01,
    'The mask should face forward after the mouse leaves',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Let the media-query change and the resulting resize reach every canvas before sampling.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  await checkTrails(page.locator('.hero'))
  const plume = page.locator('.hero .genie-smoke')
  await plume.waitFor()
  for (const part of [lamp, plume]) assert.equal(await part.evaluate((el) => el.getAnimations().length), 0)
  assert.ok(
    await plume.evaluate((canvas) => {
      const { width, height } = canvas
      const ctx = canvas.getContext('2d')
      // The center of the opening in the rotated lamp’s bounding box.
      const lamp = canvas.parentElement.querySelector('.genie-lamp').getBoundingClientRect()
      const plume = canvas.getBoundingClientRect()
      const x = ((lamp.left + lamp.width * 0.073 - plume.left) * width) / plume.width
      const y = ((lamp.top + lamp.height * 0.32 - plume.top) * height) / plume.height
      if (ctx.getImageData(x, y, 1, 1).data[3] < 128) return false
      // Follow the smoke from the lamp opening up behind the mask.
      for (let row = 0.92; row > 0.5; row -= 0.04) {
        const strip = ctx.getImageData(0, row * height, width, 1)
        if (!strip.data.some((value, i) => i % 4 === 3 && value > 64)) return false
      }
      return true
    }),
    'Smoke should reach the Genie from the spout',
  )
  const still = await poses()
  await page.mouse.move(20, 20)
  await page.waitForTimeout(300)
  const after = await poses()
  assert.ok(
    still.every((frame, i) => frame === after[i]),
    'Reduced motion should hold every pose',
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
}

export async function checkTrails(scene) {
  // Check successive strips across each reach so a short spray cannot pass.
  const trails = scene.locator('.genie-trails')
  // The first paint depends on React effects and ResizeObserver delivery.
  // Wait for the actual pixels, even when reduced motion stops the draw loop.
  const covered = await trails.page().waitForFunction(
    (canvas) => {
      const box = canvas.getBoundingClientRect()
      if (
        !box.width ||
        !box.height ||
        canvas.width !== canvas.clientWidth ||
        canvas.height !== canvas.clientHeight
      )
        return false
      const mask = canvas.parentElement.querySelector('.genie-face').getBoundingClientRect()
      const ctx = canvas.getContext('2d')
      const scale = canvas.width / box.width
      const arms = Array.from(canvas.parentElement.querySelectorAll('.cuff'), (cuff) => {
        const start = cuff.getBoundingClientRect().left
        const side = Math.sign(start - mask.left - mask.width / 2)
        const end = mask.left + mask.width * (0.5 + side * 0.16)
        const left = (Math.min(start, end) - box.left) * scale
        // Sample at least two pixels per strip on small phone portraits.
        const reach = Math.abs(end - start) * scale
        const strips = Math.max(1, Math.min(8, Math.floor(reach / 2)))
        const step = reach / strips
        for (let i = 0; i < strips; i++) {
          const x = Math.floor(left + i * step)
          const width = Math.ceil(left + (i + 1) * step) - x
          const strip = ctx.getImageData(x, 0, width, canvas.height)
          if (!strip.data.some((value, index) => index % 4 === 3 && value > 128)) return false
        }
        return true
      })
      return arms.length === 2 && arms.every(Boolean)
    },
    await trails.elementHandle(),
  )
  await covered.dispose()
}
