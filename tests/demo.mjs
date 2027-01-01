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
    assert.equal(await demo.locator('.demo-games button').count(), 7)
    await demo.getByText('Full reign', { exact: true }).click()
    await pad.locator('.pick').first().waitFor()
    assert.equal(await pad.locator('.pick').count(), 4)
    await shot(demo, 'game-choice')
    for (const name of ['Playing the Ponies', 'Sprint']) {
      await pad.locator('.pick').filter({ hasText: name }).click()
      await pad.locator('.choices .action').click()
    }
    await ready.waitFor()
    await demo
      .locator('.stage-ready .perk')
      .filter({ hasText: 'Every stride covers double distance.' })
      .waitFor()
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
    await pad.locator('.ar-book').getByText('Epona').waitFor()
    await demo.locator('.ar-result-board[aria-label*="Correct last-place pick"]').waitFor()
    await shot(demo, 'pony-bonus')
    await demo.locator('.iq-recap').waitFor()
    assert.equal(await demo.getByRole('meter').count(), 3)
    assert.equal(await pad.locator('.iq-recap').count(), 0)
    await demo.locator('.iq-gauge[aria-valuetext="-25 IQ"]').first().waitFor()
    await demo.locator('.iq-gauge[aria-valuetext="75 IQ"]').first().waitFor()
    assert.equal(await demo.locator('.iq-bank').count(), 3)
    assert.deepEqual(
      await demo
        .getByRole('meter')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-valuetext'))),
      Array(3).fill('75 IQ'),
    )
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
      // Count each impact once even when the host repaints the same collision.
      const start = AudioBufferSourceNode.prototype.start
      const hits = []
      const win = []
      let burst
      AudioBufferSourceNode.prototype.start = function (...args) {
        start.apply(this, args)
        if (this.context.state !== 'running') return
        if (document.querySelector('.cue-result')) {
          win.push({ at: args[0], duration: this.buffer.duration })
          if (this.buffer.duration > 41) {
            const observer = new MutationObserver(() => {
              if (!document.querySelector('.match > .confetti')) return
              burst = this.context.currentTime
              observer.disconnect()
            })
            observer.observe(document.querySelector('.match'), { childList: true })
          }
        } else hits.push(Math.round(this.buffer.duration * 1000))
      }
      window.winCues = () => win
      window.burstTime = () => burst
      window.hurdleCues = () => hits.splice(0).sort((a, b) => a - b)
      window.heartCues = () => {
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
    await demo.waitForFunction(() => window.winCues().length === 2)
    const [success, music] = await demo.evaluate(() => window.winCues())
    assert.ok(success.duration > 2 && success.duration < 3)
    assert.ok(music.duration > 41)
    assert.ok(Math.abs(music.at - success.at - success.duration - 1) < 0.000001)
    // Epona breaks three rails before Sakura Dash finishes. Each break plays
    // one wood crack and one explosion, alongside the single missed jump.
    assert.deepEqual(await demo.evaluate(() => window.hurdleCues()), [317, 716, 716, 716, 1116, 1116, 1116])
    await demo.locator('.match > .confetti').waitFor()
    const burst = await demo.evaluate(() => window.burstTime())
    assert.ok(burst >= music.at && burst - music.at < 0.25)
    assert.equal(await demo.locator('.match > .confetti i').count(), 64)
    const scene = demo.locator('.heart-loss .loss-scene')
    await scene.waitFor()
    assert.equal(await demo.locator('.match > .confetti').count(), 0)
    const sky = () => scene.evaluate((node) => getComputedStyle(node, '::before').opacity)
    assert.equal(await sky(), '0')
    assert.equal(await demo.locator('.loss-heart').count(), 3)
    assert.equal(await pad.locator('.heart-loss').count(), 0)
    await pad.locator('.cue-result').waitFor()
    // The TV jolts at the burst and the red sky stays after the camera settles.
    await demo.waitForFunction(
      () => getComputedStyle(document.querySelector('.loss-scene')).transform !== 'none',
    )
    assert.equal(await sky(), '1')
    await demo.waitForFunction(
      () => getComputedStyle(document.querySelector('.loss-scene')).transform === 'none',
    )
    assert.equal(await sky(), '1')
    await demo.locator('.heart-loss h1').filter({ hasText: '2 hearts left!' }).waitFor()
    await demo.locator('.iq-recap').waitFor()
    // The two heartbeats and explosion play together once on the host.
    assert.deepEqual(await demo.evaluate(() => window.heartCues()), [2500])
    assert.equal(await demo.locator('.heart-loss').count(), 0)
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
    await demo.goto(new URL('?demo=head', demo.url()).href)
    await pad.locator('.pick.head').first().click()
    await pad.locator('.choices .action').click()
    await demo.locator('.head-player strong').filter({ hasText: 'Grant' }).waitFor()
    const portrait = '.scrap-human[style*="human-orange.webp"]'
    await pad.locator('.phone-bar ' + portrait).waitFor()
    assert.equal(await pad.locator('.head-reveal').count(), 0)
    await demo.waitForFunction(() => {
      const smoke = document.querySelector('.head-smoke')
      return smoke?.currentTime > 0 && smoke.videoWidth > 0
    })
    assert.equal(await demo.locator('.head-rays').count(), 0)
    assert.ok((await demo.locator('.head-butterfly').count()) > 0)
    assert.ok((await demo.locator('.head-star').count()) > 0)
    assert.equal(
      await demo.locator('.head-zap').evaluate((el) => el.getAnimations()[0].effect.getTiming().duration),
      1300,
    )
    const motion = await demo.locator('.head-reveal').evaluate((reveal) => {
      const butterfly = reveal.querySelector('.head-butterfly')
      const wings = butterfly.getAnimations({ subtree: true }).filter((a) => a.effect.pseudoElement)
      return {
        smoke: getComputedStyle(reveal.querySelector('.head-smoke')).animationTimingFunction,
        spring: ['.head-hand', '.head-star', '.head-butterfly'].every((part) =>
          getComputedStyle(reveal.querySelector(part)).animationTimingFunction.startsWith('linear('),
        ),
        wings: wings.map(({ effect }) => {
          const { direction, iterations } = effect.getTiming()
          const frames = effect.getKeyframes()
          return (
            direction === 'alternate' &&
            iterations === Infinity &&
            frames.length === 2 &&
            frames[0].transform !== frames[1].transform
          )
        }),
      }
    })
    assert.deepEqual(motion, { smoke: 'linear', spring: true, wings: [true, true] })
    const entrance = await demo.locator('.head-reveal').evaluate((reveal) => {
      const title = reveal.querySelector('h1')
      const orange = reveal.querySelector('.scrap-orange')
      const top = reveal.getBoundingClientRect().top
      return [2750, 3450, 3900].map((time) => {
        for (const el of [title, orange]) {
          const [motion] = el.getAnimations()
          motion.pause()
          motion.currentTime = time
        }
        const box = title.getBoundingClientRect()
        return {
          bottom: box.bottom - top,
          opacity: getComputedStyle(title).opacity,
          width: orange.getBoundingClientRect().width,
        }
      })
    })
    assert.ok(entrance[0].bottom <= 0)
    assert.ok(entrance[1].bottom > 0 && entrance[1].bottom < entrance[2].bottom)
    assert.ok(entrance.every((frame) => frame.opacity === '1' && frame.width === entrance[2].width))
    const frames = await demo.locator('.head-portrait').evaluate((head) => {
      const hand = head.querySelector('.head-hand')
      const zap = head.querySelector('.head-zap')
      const smoke = head.querySelector('.head-smoke')
      const human = head.querySelector('.scrap-human')
      const orange = head.querySelector('.scrap-orange')
      const visible = (el) => Number(getComputedStyle(el).opacity) > 0.9
      const painted = (canvas) =>
        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)
      const animations = head.getAnimations({ subtree: true })
      return [600, 1050, 1700, 2300, 2800, 3900].map((time) => {
        for (const motion of animations) {
          motion.pause()
          motion.currentTime = time
        }
        return [
          visible(human),
          visible(hand) && painted(hand),
          visible(zap) && painted(zap),
          visible(smoke),
          visible(orange),
        ]
      })
    })
    assert.deepEqual(frames, [
      [true, true, false, false, false],
      [true, true, true, false, false],
      [true, true, true, false, false],
      [false, true, false, true, false],
      [false, false, false, true, true],
      [false, false, false, false, true],
    ])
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
