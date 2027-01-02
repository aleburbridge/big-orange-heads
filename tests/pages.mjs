import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { checkTemple } from './temple.mjs'
import { waitForIsland } from './demo.mjs'
import { preview } from 'vite'

const base = '/big-orange-heads/'
const server = await preview({
  base,
  build: { outDir: 'release/pages' },
  preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  // A horizontal scrollbar can take enough height to cause a second, vertical one.
  browser = await chromium.launch({
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('websocket', (socket) => errors.push(socket.url()))
  page.on('response', (response) => {
    const url = new URL(response.url())
    // GLTFLoader decodes embedded island textures with same-origin object URLs.
    const embedded = url.protocol === 'blob:' && url.origin === new URL(server.resolvedUrls.local[0]).origin
    if (response.status() >= 400 || (!embedded && !url.pathname.startsWith(base))) errors.push(response.url())
  })
  await page.goto(server.resolvedUrls.local[0] + '?demo')
  const phone = page.frameLocator('iframe')
  const ready = phone.locator('.ready-cta:enabled')
  // Give the real controller the smallest supported viewport in both orientations.
  async function sizePhone(width, height) {
    await page.locator('iframe').evaluate(
      (frame, [w, h]) => {
        frame.style.flex = 'none'
        frame.style.width = w + 'px'
        frame.style.height = h + 'px'
        frame.style.boxSizing = 'content-box'
      },
      [width, height],
    )
    await phone.locator('body').evaluate(() => document.fonts.ready.then(() => true))
  }
  await ready.waitFor()
  const monitor = page.viewportSize()
  await page.setViewportSize({ width: 1920, height: 1080 })
  assert.ok(
    await phone
      .locator('html')
      .evaluate((el) => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight),
    'Ready should fit the embedded controller without scrollbars',
  )
  await page.setViewportSize(monitor)
  for (const title of ['Genie mask', 'New demo']) {
    await page.getByRole('button', { name: title, exact: true }).click()
    const dialog = page.getByRole('dialog', { name: title })
    const fits = await dialog.evaluate((el) => {
      // Inspect the opening pose as well as the settled sheet.
      const motion = el.getAnimations({ subtree: true }).find((a) => a.animationName === 'open-sheet')
      const fits = () => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight
      if (!motion) return fits()
      motion.pause()
      motion.currentTime = 0
      const start = fits()
      motion.finish()
      return start && fits()
    })
    assert.ok(fits, title + ' should open without scrollbars')
    await dialog.getByRole('button', { name: 'Close' }).click()
  }
  // The controller runs in a separate document and needs both local font files too.
  for (const screen of [page, phone]) {
    const handwriting = await screen.locator('body').evaluate(async (body) => {
      const family = getComputedStyle(body).fontFamily
      const faces = await Promise.all(
        [400, 800].map((weight) => document.fonts.load(weight + ' 16px "Orange Hand"')),
      )
      return family.startsWith('"Orange Hand"') && new Set(faces.flat()).size === 2
    })
    assert.ok(handwriting, 'Expected regular and bold handwriting on both screens')
  }
  assert.deepEqual(await page.locator('.who b').allTextContents(), ['Grant', 'Peaches', 'Olive', 'Pip'])
  assert.equal(await page.locator('.statblock[data-muted]').count(), 1)
  assert.equal(await page.locator('.statblock svg').count(), 0)
  assert.equal(await page.locator('.statblock .stats img').count(), 0)
  const genieStats = page.locator('.statblock:has(.scrap-genie) .stats')
  assert.equal(await genieStats.locator('.royal').innerText(), 'Genie')
  assert.equal(await genieStats.locator('.genieousness').innerText(), '10 Genieousness')
  for (const card of await page.locator('.statblock').all()) {
    const name = await card.locator('.who').boundingBox()
    const score = await card.locator('.stats').boundingBox()
    assert.ok(name.y < score.y + score.height && score.y < name.y + name.height)
  }
  const stats = page.locator('.statblock:has(.scrap-human) .stats')
  assert.deepEqual(await stats.locator('b:first-child').allTextContents(), ['100 IQ', '100 IQ', '100 IQ'])
  assert.deepEqual(await stats.locator('.genieousness').allTextContents(), Array(3).fill('0 Genieousness'))
  await phone.locator('.phone[data-genie] .role').waitFor()
  assert.equal(await phone.locator('.phone-bar .stat-icon').count(), 0)
  assert.match(await phone.locator('.phone-bar .role').innerText(), /Genie · 2 ♥/)
  assert.equal(await phone.locator('.phone-bar .genieousness').innerText(), '10 Genieousness')
  await phone.getByLabel('My wishes').click()
  await phone.getByText(/Play a round to pick/).waitFor()
  await phone.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Lobby' }).waitFor()
  const display = page.locator('.scores header')
  const sides = display.locator('.score-side')
  assert.deepEqual(await sides.locator('.team-panel > text').allTextContents(), ['Genie', 'Humans'])
  assert.deepEqual(await sides.locator('.meter-panel > text').allTextContents(), ['Hearts', 'Avg IQ 100'])
  const strip = await display
    .locator('.forum-face')
    .first()
    .evaluate((face) => {
      const screen = face.querySelector('.fascia path').getBBox()
      const labels = [...face.querySelectorAll('.meter-panel text, .round-panel text')]
      return labels.map((label) => ({
        y: label.getAttribute('y'),
        below: label.getBBox().y > screen.y + screen.height,
      }))
    })
  assert.equal(strip.length, 3)
  assert.ok(strip.every((label) => label.below && label.y === strip[0].y))
  assert.deepEqual(await sides.locator('.dot-type').allTextContents(), ['2 of 2 hearts', '100 average IQ'])
  const meter = sides.first().locator('.dot-type')
  assert.equal(await meter.locator('.heart-on').count(), 2)
  // Measure each lit dot in cabinet units, before the whole sign tilts in 3D.
  const lamps = await display.locator('.dot-type path').evaluateAll((paths) =>
    paths.map((path) => {
      const local = path.ownerSVGElement.getCTM().inverse().multiply(path.getCTM())
      return [local.a, local.d, parseFloat(getComputedStyle(path).strokeWidth)]
    }),
  )
  assert.equal(lamps.length, 7)
  const iq = sides.last().locator('.dot-type path').last()
  assert.equal(await iq.evaluate((path) => path.getAttribute('d').split('M').length - 1), 100)
  for (const [x, y, width] of lamps) {
    assert.ok(Math.abs(x - 118 / 17) < 0.001 && Math.abs(y - x) < 0.001)
    assert.equal(width, 0.81)
  }
  const message = display.locator('.score-message')
  assert.deepEqual(await message.locator('.dot-type').allTextContents(), ['Reign 1', '3/4 ready'])
  const left = await sides.first().boundingBox()
  const right = await sides.last().boundingBox()
  const front = await display.locator('.forum-face').first().boundingBox()
  const side = await display.locator('.return').boundingBox()
  const cards = await page.locator('.roster').boundingBox()
  assert.ok(left.x < right.x && front.x < side.x && side.width < front.width)
  assert.ok(side.x + side.width < cards.x)
  for (const face of await display.locator('.forum-face').all()) {
    const depths = await face
      .locator(':scope > svg')
      .evaluateAll((layers) => layers.map((layer) => new DOMMatrix(getComputedStyle(layer).transform).m43))
    assert.equal(depths.length, 5)
    assert.ok(depths[0] < 0 && depths[1] === 0)
    assert.ok(depths.every((z, i) => i === 0 || z > depths[i - 1]))
  }
  const rig = display.locator('.forum-rig')
  await rig.locator('.forum-rope').waitFor()
  const swing = await rig.evaluate((node) => {
    const motion = node.getAnimations()[0]
    motion.pause()
    const duration = motion.effect.getTiming().duration
    return [0, duration].map((time) => {
      motion.currentTime = time
      const { left, right } = node.getBoundingClientRect()
      return { left, right }
    })
  })
  assert.ok(swing[0].left > swing[1].left && swing[0].right < cards.x)
  const palace = page.locator('.cloud-palace')
  await palace.waitFor()
  // Compare the projected centers, not just the declared translateZ values.
  // Flattening the layers makes the two cloud banks travel together.
  const centers = () =>
    palace.locator(':scope > div').evaluateAll((sheets) =>
      sheets.map((sheet) => {
        const box = sheet.getBoundingClientRect()
        return box.left + box.width / 2
      }),
    )
  const before = await centers()
  // Ready keeps the sky and both cloud banks, without the lobby's moon.
  assert.equal(before.length, 3)
  assert.equal(await palace.locator('.copper-moon').count(), 0)
  const scene = await page.locator('.match .depth-scene').boundingBox()
  await page.mouse.move(scene.x + 1, scene.y + scene.height / 2)
  await page.locator('.match .layers').evaluateAll(async (layers) => {
    await Promise.all(layers.flatMap((layer) => layer.getAnimations().map((animation) => animation.finished)))
  })
  const travel = (await centers()).map((x, i) => x - before[i])
  assert.ok(
    travel.every((dx, i) => dx > 0 && (i === 0 || dx < travel[i - 1])),
    travel.join(', '),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await rig.evaluate((node) => node.getAnimations().length), 0)
  await page.mouse.move(scene.x + scene.width - 1, scene.y + scene.height / 2)
  assert.deepEqual(await centers(), before)
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.locator('html').evaluate((el) => el.scrollWidth === el.clientWidth))
  await page.setViewportSize(viewport)
  const sky = page.locator('.match .night-sky')
  assert.equal(await sky.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.ok((await sky.evaluate((el) => el.getAnimations({ subtree: true }).length)) > 0)
  for (const human of [false, true])
    for (const title of [
      'Playing the Ponies',
      'Omega Genie',
      'Penguin’s Arena',
      'Killer Geen Black',
      'Async Chess',
      'Temple Run',
      'Bumper Balls 64',
    ]) {
      if (human || title !== 'Playing the Ponies') {
        await page.getByRole('button', { name: 'New demo' }).click()
        await page.locator('dialog').getByRole('button', { name: title, exact: true }).click()
      }
      await page.getByRole('heading', { name: title, exact: true }).waitFor()
      if (human || title === 'Penguin’s Arena')
        await page.locator('.demo-phone select').selectOption(human ? 'demo-1' : 'demo-0')
      assert.equal(await sides.locator('.team-panel .dot-type').count(), 2)

      const format = ['Bumper Balls 64', 'Temple Run', 'Penguin’s Arena'].includes(title)
        ? 'Genie showdown'
        : 'Reign 1'
      assert.equal(await message.locator('.dot-type').first().textContent(), format)
      if (format === 'Genie showdown') {
        assert.match(await page.locator('.room-mark').textContent(), /Genie showdown/)
        const field = title === 'Temple Run' ? '.temple-seat[aria-label]' : '.game-world'
        await page.locator(`.preview-screen ${field}`).first().waitFor()
      }
      const empty = format === 'Genie showdown' ? 2 : 0
      assert.equal(await meter.locator('.heart-off').count(), empty)
      assert.equal(await meter.locator('.heart-lost').count(), 0)

      await ready.waitFor()
      for (const [width, height] of [
        [568, 320],
        [320, 568],
      ]) {
        await sizePhone(width, height)
        for (const control of await phone.locator('.ready-cta').all()) {
          assert.ok(
            await control.evaluate((node) => {
              const r = node.getBoundingClientRect()
              return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44
            }),
            title + ' Ready clipped at ' + width,
          )
        }
      }
      const reduce = title === 'Playing the Ponies'
      if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' })
      // Capture the short entrance while the game initializes its renderer.
      const [flight] = await Promise.all([
        page.waitForFunction(() => {
          const palace = document.querySelector('.round-palace[data-flight="enter"]')
          const names = palace?.getAnimations({ subtree: true }).map((a) => a.animationName)
          return names?.includes('sky-dissolve') && names
        }),
        ready.click(),
      ])
      const animations = await flight.jsonValue()
      await flight.dispose()
      for (const name of ['forum-fall', 'pass-camera', 'sky-push', 'bank-near', 'bank-far'])
        assert.equal(animations.includes(name), !reduce, title + ' ' + name)
      await page.locator('.match:not(:has([data-flight], .round-panel)) > .game-screen:visible').waitFor()
      assert.ok(await page.getByRole('region', { name: title, exact: true }).isVisible())
      assert.equal(await page.locator('.scores, .night-sky, .cloud-palace').count(), 0)
      if (reduce) await page.emulateMedia({ reducedMotion: 'no-preference' })
      // A streaming music request can stay open across games. Wait for the playable views.
      if (title === 'Bumper Balls 64') await waitForIsland(page)
      if (title === 'Penguin’s Arena') {
        await page.locator('.game-screen .penguin-field[data-view="overhead-3d"]').waitFor()
        const mode = human ? 'first-person-3d' : 'overhead-3d'
        await phone.locator(`.penguin-eyes[data-view="${mode}"]`).waitFor()
        assert.equal(await phone.locator('.penguin-stick:visible').count(), human ? 2 : 0)
      }

      await phone.locator('.phone-root > :visible').first().waitFor()
      await phone.getByRole('heading', { name: title, exact: true }).waitFor()
      for (const [width, height] of [
        [320, 568],
        [568, 320],
      ]) {
        await sizePhone(width, height)
        const fits = await phone
          .locator(title === 'Async Chess' ? '.ar-board' : '.phone-root')
          .evaluate(
            (node) =>
              document.documentElement.scrollWidth <= innerWidth &&
              node.getBoundingClientRect().bottom <= innerHeight + 1,
          )
        assert.ok(fits, title + ' controls overflow at ' + width)
      }
      await page.locator('iframe').evaluate((frame) => frame.removeAttribute('style'))
      assert.deepEqual(errors, [])
      if (title === 'Temple Run') await checkTemple(page, phone, human)
      console.log('Passed · static demo', title, human ? 'human' : 'Genie')
    }
} finally {
  await browser?.close()
  await server.close()
}
