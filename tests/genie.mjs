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

export async function checkMaskMotion(page) {
  const face = page.locator('.hero .genie-face')
  await checkMask(face)
  const parts = page.locator('.hero canvas')
  assert.equal(await parts.count(), 7)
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
  const initial = await poses()
  await page.mouse.move(width - 10, height - 10)
  await page.waitForTimeout(350)
  const moving = await poses()
  assert.ok(
    moving.every((frame, i) => frame !== initial[i]),
    'The mask, hands, lamp and crystals should all move',
  )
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
