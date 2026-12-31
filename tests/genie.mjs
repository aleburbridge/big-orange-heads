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
  const initial = await poses()
  await page.waitForTimeout(350)
  const moving = await poses()
  assert.ok(
    moving.every((frame, i) => frame !== initial[i]),
    'The mask, hands, lamp and crystals should all move',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Let the media-query change and the resulting resize reach every canvas before sampling.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  const still = await poses()
  await page.waitForTimeout(300)
  const after = await poses()
  assert.ok(
    still.every((frame, i) => frame === after[i]),
    'Reduced motion should hold every pose',
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
}
