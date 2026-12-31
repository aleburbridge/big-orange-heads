import { strict as assert } from 'node:assert'

export async function checkPenguins(host, phones, shot) {
  const [human, genie] = phones
  const field = host.locator('.penguin-field')
  const eyes = human.locator('.penguin-eyes')
  await field.waitFor()
  await eyes.waitFor()
  await human.setViewportSize({ width: 320, height: 568 })
  await human.emulateMedia({ reducedMotion: 'reduce' })
  const sticks = human.locator('.penguin-stick')
  const session = await human.context().newCDPSession(human)
  try {
    const touches = []
    for (let id = 0; id < 2; id++) {
      const b = await sticks.nth(id).boundingBox()
      assert(b.width >= 44 && b.y + b.height < 568)
      touches.push({ id, x: b.x + b.width * (id ? 0.55 : 0.33), y: b.y + b.height * 0.5 })
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches })
    }
    await human.getByText('Reloading…').waitFor()
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: touches.slice(1) })
    await shot(human, 'penguins-small')
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } finally {
    await session.detach()
  }
  await human.setViewportSize({ width: 568, height: 320 })
  await shot(human, 'penguins-landscape')
  const url = human.url()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await human.goto(url)
  await host.locator('.paused').waitFor({ state: 'hidden' })
  await eyes.waitFor()
  await human.emulateMedia({ reducedMotion: 'no-preference' })
  await human.setViewportSize({ width: 390, height: 844 })
  await shot(host, 'penguins-host')
  await shot(genie, 'penguins-genie')
  // The Genie backs over the north rim. The result locks on both phones.
  await genie.keyboard.down('s')
  await human.getByText('Humans win', { exact: true }).waitFor()
  await genie.keyboard.up('s')
  await genie.getByText('Humans win', { exact: true }).waitFor()
  await shot(host, 'penguins-finish')
}
