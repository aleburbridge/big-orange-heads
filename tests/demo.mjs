import { strict as assert } from 'node:assert'
export async function checkDemo(host, shot) {
  const room = await host.locator('.join-address').textContent()
  const playDemo = host.getByRole('button', { name: 'Play demo' })
  const hit = await playDemo.boundingBox()
  const label = playDemo.locator('span')
  const icon = playDemo.locator('svg')
  const labelY = (await label.boundingBox()).y
  const iconY = (await icon.boundingBox()).y
  await playDemo.hover()
  await playDemo.evaluate(async (button) => {
    await Promise.all(button.getAnimations({ subtree: true }).map((motion) => motion.finished))
  })
  assert.deepEqual(await playDemo.boundingBox(), hit)
  assert.equal((await label.boundingBox()).y, labelY - 2)
  assert.equal((await icon.boundingBox()).y, iconY - 2)
  const [demo] = await Promise.all([host.context().waitForEvent('page'), playDemo.click()])
  const errors = []
  demo.on('pageerror', (e) => errors.push(String(e)))
  demo.setDefaultTimeout(14000)
  await demo.setViewportSize({ width: 1280, height: 720 })
  const pad = demo.frameLocator('iframe[title="Demo controller"]')
  const ready = pad.locator('.ready-cta:enabled')
  const play = async () => {
    await Promise.all([
      demo.locator('[data-flight="enter"]').waitFor(),
      pad.locator('.phone-root[inert]').waitFor({ state: 'attached' }),
      ready.click(),
    ])
    await demo.locator('[data-flight="enter"]').waitFor({ state: 'detached' })
    for (const screen of [demo, pad]) assert.equal(await screen.locator('.cue-countdown').count(), 0)
    await demo.locator('.game-screen:visible').waitFor()
    await pad.locator('.ready-cta').waitFor({ state: 'detached' })
    assert.equal(await demo.locator('.scores').count(), 0)
    assert.equal(await pad.locator('.phone-title').count(), 0)
    assert.equal(await pad.locator('.phone-bar .role .stat-icon').count(), 0)
  }
  try {
    await ready.waitFor()
    // The demo phone lives in a different document from the host.
    for (const label of [demo.locator('.room-mark'), pad.locator('.phone-bar strong')]) {
      const gestures = await label.evaluate((el) => {
        const allowed = (type, button = 0) =>
          el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button }))
        return [
          getComputedStyle(el).userSelect,
          allowed('contextmenu', 2),
          allowed('mousedown', 1),
          allowed('dragstart'),
          allowed('mousedown'),
        ]
      })
      assert.deepEqual(gestures, ['none', false, false, false, true])
    }
    await demo.addInitScript(() => {
      const random = Math.random
      Math.random = () => window.paces?.shift() ?? random()
    })
    await demo.route('**/big-orange-heads-options.json', async (route) => {
      const settings = await (await route.fetch()).json()
      settings.minigames.horseRace.trackUnits = 8
      settings.minigames.horseRace.strideMs = 650
      await route.fulfill({ json: settings })
    })
    await demo.reload()
    await ready.waitFor()
    await demo.getByRole('button', { name: 'New demo' }).click()
    assert.equal(await demo.locator('.demo-games button').count(), 8)
    await demo.getByText('Full reign', { exact: true }).click()
    await pad.locator('.pick').first().waitFor()
    assert.equal(await pad.locator('.pick').count(), 5)
    await pad.locator('.pick').filter({ hasText: 'Killer Geen Black' }).waitFor()
    await shot(demo, 'game-choice')
    for (const name of ['Playing the Ponies', 'Sprint']) {
      await pad.locator('.pick').filter({ hasText: name }).click()
      await pad.locator('.choices .action').click()
    }
    await ready.waitFor()
    await demo.locator('.stage-ready .perk').filter({ hasText: 'Sprint' }).waitFor()
    await shot(demo, 'sprint-ready')
    await play()
    const genie = pad.locator('.ar-pick')
    await genie.first().waitFor()
    assert.equal(await genie.count(), 3)
    await pad.getByText('Predict last place').waitFor()
    await demo.locator('.ar-paddock').filter({ hasText: '3 / 4 picked' }).waitFor()
    await demo.evaluate(() => {
      window.paces = [0.95, 0.1, 0.4, 0.6, ...Array(12).fill(0.25)]
    })
    await genie.first().click()
    await pad.locator('.ar-book').getByText('Ganonhorse').waitFor()
    await demo.locator('.ar-result-board[aria-label*="Correct last-place pick"]').waitFor()
    await shot(demo, 'pony-bonus')
    const recap = demo.locator('.iq-recap')
    await recap.waitFor()
    assert.equal(await demo.getByRole('meter').count(), 3)
    assert.equal(await pad.locator('.iq-recap').count(), 0)
    assert.equal(await recap.locator('h1').textContent(), 'Results')
    assert.match(await recap.locator('footer').textContent(), /Wishes/)
    // Sample on animation frames. Locator backoff can miss the 400 ms signed readout.
    const tally = (stage, label, score) =>
      demo.waitForFunction(
        ([stage, label, score]) => {
          const panel = document.querySelector('.iq-recap')
          if (panel?.dataset.stage !== stage || panel.querySelector('h2')?.textContent.trim() !== label)
            return false
          const meters = Array.from(panel.querySelectorAll('[role="meter"]'))
          return (
            meters.length === 3 &&
            meters.every(
              (el) =>
                el.querySelector('.iq-digits title').textContent === String(score) &&
                el.getAttribute('aria-valuetext') === score + ' IQ',
            )
          )
        },
        [stage, label, score],
      )
    assert.deepEqual(await recap.locator('.iq-digits title').allTextContents(), Array(3).fill('100'))
    await tally('reason', 'Horse lost', 100)
    assert.equal(await recap.locator('.iq-ticket b').count(), 0)
    await tally('hit', 'Horse lost', -5)
    await tally('hit', 'Horse lost', 95)
    await tally('reason', 'Last place predicted', 95)
    await tally('hit', 'Last place predicted', 90)
    await tally('reason', 'Humans lost', 90)
    const meter = recap.getByRole('meter').first()
    await meter.evaluate((el) => {
      window.readings = []
      const observer = new MutationObserver(() => {
        const digits = Number(el.querySelector('.iq-digits title').textContent)
        const lamps = el.querySelector('.iq-bank path:last-child').getAttribute('d').split('M').length - 1
        window.readings.push([digits, lamps])
        if (digits === 70) observer.disconnect()
      })
      observer.observe(el, { attributes: true, attributeFilter: ['aria-valuenow'] })
    })
    await tally('hit', 'Humans lost', -20)
    await shot(demo, 'iq-impact')
    await tally('hit', 'Humans lost', 70)
    const readings = await demo.evaluate(() => window.readings)
    assert.ok(readings.some(([n, lamps]) => n === -20 && lamps < 90 && lamps > 70))
    assert.ok(
      readings.every(
        ([n, lamps], i) => n === (lamps === 70 ? 70 : -20) && (!i || lamps < readings[i - 1][1]),
      ),
    )
    assert.deepEqual(readings.at(-1), [70, 70])
    assert.equal(await recap.locator('.iq-ticket b').count(), 0)
    for (const selector of [
      'h1',
      '.iq-round',
      'h2',
      '.iq-ticket strong',
      '.iq-genie',
      'footer > span:last-child',
    ])
      assert.ok(await recap.locator(selector + ' .cut-letter').count())
    await shot(demo, 'human-iq')
    await demo.getByRole('button', { name: 'New demo' }).click()
    await demo.locator('dialog').getByRole('button', { name: 'Playing the Ponies', exact: true }).click()
    await ready.waitFor()
    await demo.locator('.demo-phone select').selectOption('demo-1')
    await ready.waitFor()
    await play()
    const picks = pad.locator('.ar-pick')
    await picks.first().waitFor()
    assert.equal(await picks.count(), 3)
    for (const choice of await picks.all()) {
      const hit = await choice.boundingBox()
      assert.ok(hit.width >= 44 && hit.height >= 44)
    }
    await demo.locator('.ar-paddock').filter({ hasText: '3 / 4 picked' }).waitFor()
    await demo.evaluate(() => {
      // Check the decoded buffers. One miss and two smashes must play once
      // each even when the host paints the same collision on several frames.
      const start = AudioBufferSourceNode.prototype.start
      const hits = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args)
        if (this.context.state === 'running') hits.push(Math.round(this.buffer.duration * 1000))
      }
      window.hurdleCues = () => {
        AudioBufferSourceNode.prototype.start = start
        return hits.sort((a, b) => a - b)
      }
      // #1 misses the first rail, then clears the other three.
      window.paces = [0, 0.97, 0.8, 0.9, 0.75, ...Array(11).fill(0.25)]
    })
    await picks.first().click()
    await pad.locator('.ar-book.ar-slowed').waitFor()
    await pad.getByText('Missed hurdle!', { exact: true }).waitFor()
    await pad.locator('.ar-tag').filter({ hasText: '2 / 8' }).waitFor()
    await pad.locator('.ar-book.ar-slowed').waitFor({ state: 'detached' })
    assert.equal(await picks.count(), 0)
    await demo.locator('.ar-broadcast[aria-label]').waitFor()
    await shot(demo, 'demo-race')
    await demo.locator('.cue-result').filter({ hasText: 'Humans win!' }).waitFor()
    // One short bonk, two wood cracks and two explosions.
    assert.deepEqual(await demo.evaluate(() => window.hurdleCues()), [317, 716, 716, 1116, 1116])
    await demo.emulateMedia({ reducedMotion: 'reduce' })
    const still = demo.locator('.iq-recap[data-stage="hit"]').filter({ hasText: 'Hit a fence' })
    await demo.waitForFunction(() => document.querySelector('.iq-recap [aria-valuetext="-2 IQ"]'))
    assert.ok((await still.locator('.iq-digits title').allTextContents()).includes('-2'))
    assert.deepEqual(
      await still.evaluate((el) => el.getAnimations({ subtree: true }).map((a) => a.animationName)),
      [],
    )
    await demo.emulateMedia({ reducedMotion: 'no-preference' })
    await demo.unroute('**/big-orange-heads-options.json')
    await demo.goto(new URL('?demo=midgame', demo.url()).href)
    await ready.waitFor()
    await play()
    await pad.getByRole('button', { name: 'Pick #1 Sakura Dash' }).click()
    await pad.getByRole('button', { name: 'Nitro ×2' }).click()
    await pad.getByRole('button', { name: 'Nitro ×1' }).click()
    await pad.locator('.ar-nitro').waitFor({ state: 'hidden' })
    await pad.getByRole('button', { name: 'Peel ×2' }).click()
    assert.equal(await pad.locator('.ar-target:enabled').count(), 4)
    await pad.locator('.ar-target').first().click()
    await pad.getByRole('button', { name: 'Peel ×1' }).click()
    await pad.locator('.ar-target').nth(1).click()
    await pad.locator('.ar-peel').waitFor({ state: 'hidden' })
    await demo.locator('.ar-broadcast[aria-label*="LEAD"][aria-label*="m,"]').waitFor()
    await shot(demo, 'pony-powers')
    await demo.goto(new URL('?demo=geen&seats=3&twist=bombs', demo.url()).href)
    await ready.waitFor()
    assert.equal(await demo.locator('.demo-phone select option').count(), 3)
    await demo.locator('.stage-ready .perk').filter({ hasText: 'Bombs Away' }).waitFor()
    await demo.locator('.advantage').filter({ hasText: '5 berries · Workers respawn in 5s' }).waitFor()
    for (const screen of [demo, pad]) {
      const face = await screen
        .locator('.sticker-geen .prop')
        .evaluate((prop) => getComputedStyle(prop, '::after').backgroundImage)
      assert.match(face, /genie\.webp/)
    }
    await ready.click()
    await demo.locator('.match .cue-countdown').waitFor()
    await demo.locator('.match .cue-countdown').waitFor({ state: 'detached' })
    await pad.locator('.geen-dash').click()
    await demo.locator('.geen-field').waitFor()
    await pad.locator('.geen-monitor').waitFor()
    await shot(demo, 'geen-dash')
    // Without another attack both bots can finish stocking the hive.
    await demo.locator('.match .cue-result').filter({ hasText: 'Humans win!' }).waitFor({ timeout: 35000 })
    await pad.locator('.pick').first().waitFor()
    assert.equal(await pad.locator('.pick').count(), 5)
    await demo.goto(new URL('?demo=penguins', demo.url()).href)
    await ready.click()
    await Promise.all(
      [demo, pad].map((screen) => screen.locator('.cue-countdown canvas.round-count').waitFor()),
    )
    await demo.goto(new URL('?demo=head', demo.url()).href)
    await pad.locator('.pick.head').first().click()
    await pad.locator('.choices .action').click()
    await demo.locator('.head-player strong').filter({ hasText: 'Grant' }).waitFor()
    const portrait = '.scrap-human[style*="human-orange.webp"]'
    await pad.locator('.phone-bar ' + portrait).waitFor()
    assert.equal(await pad.locator('.head-reveal').count(), 0)
    const [front, edge, back] = await demo.locator('.head-flip').evaluate((head) => {
      const [flip] = head.getAnimations()
      flip.pause()
      return [900, 1410, 2500].map((time) => {
        flip.currentTime = time
        const { width, bottom } = head.getBoundingClientRect()
        return { width, bottom, facing: new DOMMatrix(getComputedStyle(head).transform).m11 }
      })
    })
    assert.ok(front.facing > 0 && back.facing < 0)
    assert.ok(edge.width < front.width * 0.15 && back.width > front.width)
    assert.ok(Math.abs(front.bottom - back.bottom) < 1)
    await shot(demo, 'big-orange-head')
    await demo.locator('.stage-reveal').waitFor()
    await ready.waitFor()
    assert.equal(await demo.locator('.statblock ' + portrait).count(), 1)
    await demo.locator('.statblock').filter({ hasText: 'Grant' }).locator(portrait).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await demo.close()
  }
  assert.equal(await host.locator('.join-address').textContent(), room)
}
export function waitForIsland(page) {
  return page.waitForFunction(() => {
    const canvas = document.querySelector('.showdown-arena')
    if (!canvas) return false
    const [r, g, b, a] = canvas.getContext('2d').getImageData(10, 10, 1, 1).data
    return a === 255 && b > g && b > r
  })
}
