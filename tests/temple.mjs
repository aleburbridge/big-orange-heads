import assert from 'node:assert/strict'

export async function checkTemple(page, phone, human) {
  const runners = page.locator('.temple-seat')
  assert.equal(await runners.count(), 3)
  assert.deepEqual(await runners.locator('header strong').allTextContents(), ['Peaches', 'Olive', 'Pip'])
  if (human) {
    const pad = phone.locator('.temple-pad')
    await phone.locator('.temple-pad[aria-label*="Running"]').waitFor()
    await pad.focus()
    await pad.press('ArrowDown')
    await phone.locator('.temple-pad[aria-label*="Rolling"]').waitFor()
    return
  }
  const buttons = phone.locator('.temple-targets button')
  assert.equal(await buttons.count(), 3)
  const target = buttons.first()
  await target.click()
  await phone
    .locator('.temple-targets h2')
    .filter({ hasText: /Anvil in/ })
    .waitFor()
  assert.ok(await target.isDisabled())
  await page.screenshot({ path: 'test-results/temple-attack.png' })
}
