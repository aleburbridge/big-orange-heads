import { strict as assert } from 'node:assert'
import { checkGenieTiming, checkMask, checkTrails } from './genie.mjs'
import { waitForRecovery } from './temple.mjs'

// A blue ocean fills the corners in 3D. The overhead fallback leaves them transparent.
export function waitForIsland(page) {
  return page.waitForFunction(() => {
    const canvas = document.querySelector('.showdown-arena')
    if (!canvas) return false
    const [r, g, b, a] = canvas.getContext('2d').getImageData(10, 10, 1, 1).data
    return a === 255 && b > g && b > r
  })
}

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
      demo.locator('.cue-countdown canvas.round-count').waitFor(),
      pad.locator('.cue-countdown canvas.round-count').waitFor(),
      pad.locator('.phone-root[inert]').waitFor({ state: 'attached' }),
      ready.click(),
    ])
    await demo.locator('.cue-countdown').waitFor({ state: 'detached' })
    await demo.locator('.game-screen:visible').waitFor()
    await pad.locator('.ready-cta').waitFor({ state: 'detached' })
    assert.equal(await demo.locator('.scores').count(), 0)
    assert.equal(await pad.locator('.phone-title').count(), 0)
    assert.equal(await pad.locator('.phone-bar .role .stat-icon').count(), 0)
  }
  const fresh = async (title) => {
    await demo.getByRole('button', { name: 'New demo' }).click()
    await demo.locator('dialog').waitFor()
    assert.equal(
      await demo.locator('dialog').getByRole('button', { name: 'Pachinko', exact: true }).count(),
      0,
    )
    await demo.locator('dialog').getByRole('button', { name: title, exact: true }).click()
    await demo.getByRole('heading', { name: title, exact: true }).waitFor()
    await ready.waitFor()
  }
  try {
    await ready.waitFor()
    await demo.addInitScript(() => {
      const random = Math.random
      Math.random = () => window.paces?.shift() ?? random()
    })
    let fullCatalog = false
    await demo.route('**/big-orange-heads-options.json', async (route) => {
      const settings = await (await route.fetch()).json()
      settings.popups.chancePerPlayerPercent = 0
      settings.minigames.horseRace.trackUnits = 8
      settings.minigames.horseRace.strideMs = 650
      if (fullCatalog) settings.wheel.disabled = []
      await route.fulfill({ json: settings })
    })
    await demo.reload()
    // Probe the four rotated corners. The screen-aligned bounding box can
    // extend outside a wedge even when the word itself fits.
    const wheel = await demo.locator('.wheel-rig').evaluate((rig) => {
      const clipped = []
      const probe = document.createElement('span')
      probe.style.position = 'absolute'
      for (const slice of rig.querySelectorAll('.wedge')) {
        const words = slice.querySelectorAll('.cut-word')
        const fits = Array.from(words).every((word) => {
          word.style.position = 'relative'
          word.append(probe)
          for (const left of ['0%', '100%']) {
            for (const top of ['0%', '100%']) {
              Object.assign(probe.style, { left, top })
              const { x, y } = probe.getBoundingClientRect()
              if (!document.elementsFromPoint(x, y).includes(slice)) return false
            }
          }
          return true
        })
        if (!words.length || !fits) clipped.push(slice.textContent)
      }
      probe.remove()
      return {
        clipped,
        labels: Array.from(rig.querySelectorAll('.wedge .read-title'), (title) => title.textContent),
        pegs: rig.querySelectorAll('.wheel-peg').length,
        art: rig.querySelectorAll('.sticker, .wheel-eye').length,
      }
    })
    assert.deepEqual(wheel, {
      clipped: [],
      labels: ['Chess', 'Heart Attack', 'Penguins', 'Ponies', 'Temple'],
      pegs: 5,
      art: 0,
    })
    await demo.getByRole('button', { name: 'New demo' }).click()
    assert.deepEqual(await demo.locator('.demo-games button').allTextContents(), [
      'Bumper Balls 64',
      'Async Chess',
      'Heart Attack',
      'Penguin’s Arena',
      'Playing the Ponies',
      'Temple Run',
    ])
    await demo.getByRole('button', { name: 'Close', exact: true }).click()
    await ready.waitFor()
    const select = demo.getByRole('combobox')
    const names = ['Grant', 'Peaches', 'Olive', 'Pip']
    assert.deepEqual(await demo.locator('.who b').allTextContents(), names)
    for (const [index, name] of names.entries()) {
      await select.selectOption({ index })
      await pad.locator('.phone-bar strong').filter({ hasText: name }).waitFor()
      await ready.waitFor()
    }
    // The opener chooses a random Genie. Drive the human win and its wish from the same seat.
    const roles = await select.locator('option').allTextContents()
    const genie = roles.findIndex((seat) => seat.includes('Genie'))
    await select.selectOption({ index: genie })
    await pad.locator('.phone-bar .role .lucide-gem').waitFor()
    const masks = demo.getByRole('button', { name: 'Genie mask' })
    await masks.click()
    assert.equal(await demo.locator('.mask-picker button').count(), 8)
    await demo.getByRole('button', { name: 'Bejeweled', pressed: true }).waitFor()
    await demo.getByRole('button', { name: 'Japanese Oni' }).hover()
    await demo.locator('.mask-preview [data-mask="oni"]').waitFor()
    await shot(demo, 'demo-masks')
    await demo.getByRole('button', { name: 'Japanese Oni' }).click()
    await ready.waitFor()
    assert.equal(await select.evaluate((el) => el.selectedIndex), genie)
    assert.match(
      await pad.locator('.phone-bar .scrap-genie').evaluate((el) => getComputedStyle(el).backgroundImage),
      /masks\/oni\/genie\.webp/,
    )
    await checkGenieTiming(pad.locator('.phone-title .sticker-horseRace .hat'), 1)
    const rider = roles.findLastIndex((seat) => !seat.includes('Genie'))
    await select.selectOption({ index: rider })
    await pad.locator('.phone-bar strong').filter({ hasText: names[rider] }).waitFor()
    await pad.locator('.phone-bar .role .hash-brown').waitFor()
    await demo.locator('.score-message').filter({ hasText: '3/4' }).waitFor()
    const horse = demo.locator('.playbill .sticker-horseRace .prop')
    assert.match(
      await horse.evaluate((el) => getComputedStyle(el, '::before').backgroundImage),
      /race\/ganondorf\.webp/,
    )
    assert.match(
      await horse.evaluate((el) => getComputedStyle(el, '::after').backgroundImage),
      /oni\/genieHorse\.webp/,
    )
    assert.match(
      await pad
        .locator('.phone-title .sticker-horseRace .prop')
        .evaluate((el) => getComputedStyle(el).backgroundImage),
      /race\/runners\.png/,
    )
    assert.equal(await demo.locator('.stage-ready p').count(), 0)
    assert.equal(await pad.locator('.phone-title p').count(), 0)
    await shot(demo, 'demo-ready')
    await play()
    assert(await masks.isDisabled())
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
    for (const screen of [demo, pad]) {
      await screen.locator('.cue-result .hash-brown').waitFor({ state: 'attached' })
      assert.equal(await screen.locator('.cue-result .lucide-gem').count(), 0)
    }
    const hoist = await demo.locator('[data-flight="return"] .jumbotron').evaluate((board) => {
      const rope = board.querySelector('.forum-rope')
      const field = board.closest('.match').getBoundingClientRect()
      const lift = board.getAnimations().find((a) => a.animationName === 'forum-hoist')
      const time = lift.currentTime
      const duration = lift.effect.getTiming().duration
      const camera = parseFloat(getComputedStyle(board.closest('.stage-camera')).perspective)
      const ropeDepth = () =>
        parseFloat(getComputedStyle(board).translate.split(' ').at(-1)) +
        new DOMMatrix(getComputedStyle(rope).transform).m43
      lift.currentTime = 0
      const behindCamera = ropeDepth() > camera
      lift.currentTime = duration * 0.66
      const entry = rope.getBoundingClientRect()
      const visible = ropeDepth() < camera && entry.right > field.left && entry.left < field.right
      const below = board.getBoundingClientRect().top >= field.bottom
      lift.currentTime = duration * 0.8
      const raised =
        board.getBoundingClientRect().top < field.bottom && rope.getBoundingClientRect().bottom < field.bottom
      lift.currentTime = time
      const rig = board.querySelector('.forum-rig')
      const swing = rig.getAnimations().find((a) => a.animationName === 'forum-settle')
      const before = swing.currentTime
      const tilt = (fraction) => {
        swing.currentTime = swing.effect.getTiming().delay + duration * fraction
        return new DOMMatrix(getComputedStyle(rig).transform).b
      }
      const rising = tilt(0.63)
      const settling = tilt(0.91)
      swing.currentTime = before
      if (rising * settling >= 0 || Math.abs(settling) >= Math.abs(rising))
        throw Error('The suspended board should swing back through a smaller angle')
      return { behindCamera, visible, below, raised }
    })
    assert.deepEqual(hoist, { behindCamera: true, visible: true, below: true, raised: true })
    await demo.locator('.cue-return').waitFor({ state: 'detached' })
    assert.match(
      await demo.locator('.forum-rig').evaluate((el) => getComputedStyle(el).animationName),
      /forum-settle/,
    )
    await demo.getByText(/Sakura Dash won in/).waitFor()
    const wish = demo.locator('.stage-wish')
    await wish.locator('.tag .hash-brown').waitFor()
    await checkMask(wish.locator('.genie-face[data-mask="oni"]'))
    assert.equal(await wish.locator('.genie-palm:visible').count(), 2)
    assert.equal(await demo.locator('.copper-moon').isVisible(), false)
    await checkGenieTiming(wish.locator('.genie-portrait, .genie-orbit'), 2)
    await checkTrails(wish)
    await shot(demo, 'demo-wish')
    // Countdown and bot lock updates must leave the Genie's motion running.
    await demo.setViewportSize({ width: 947, height: 867 })
    const portrait = demo.locator('.stage-wish .genie-portrait')
    await portrait.waitFor()
    await demo.waitForFunction(
      () => {
        const float = document.querySelector('.stage-wish .genie-portrait')?.getAnimations()[0]
        return float?.currentTime > 1500
      },
      null,
      { timeout: 5000 },
    )
    await demo.setViewportSize({ width: 1280, height: 720 })
    await pad.locator('.pick:not(.legendary)').first().click()
    await pad.locator('.choices .action').click()
    assert.ok(
      await demo
        .locator('.stage-reveal .reveal')
        .evaluate((list) => list.scrollWidth === list.clientWidth && list.scrollHeight === list.clientHeight),
      'Tilted wish slips should fit without scrollbars',
    )
    await ready.waitFor()
    assert.match(await demo.locator('.room-mark').innerText(), /Round 2/i)
    await select.selectOption({ index: 0 })
    await pad.locator('.phone-bar strong').filter({ hasText: 'Grant' }).waitFor()
    await select.selectOption({ index: rider })
    await pad.locator('.phone-bar strong').filter({ hasText: names[rider] }).waitFor()
    await pad.getByLabel('My wishes').click()
    await pad.getByRole('dialog').getByText(/^1× /).waitFor()
    await pad.getByLabel('Close', { exact: true }).click()
    assert.equal(await host.locator('.join-address').textContent(), room)
    assert.equal(await host.locator('.seated').count(), 0)
    console.log('Passed · four test players, race, wishes, bot voting and lobby isolation')
    // Exercise the disabled games only in this test's settings.
    fullCatalog = true
    await demo.reload()
    await ready.waitFor()
    for (const title of ['Phone Throw', 'Don’t Spill', 'Punching', 'Async Chess']) {
      await fresh(title)
      await play()
      if (title === 'Phone Throw') {
        // A desktop without sensors must time out without a second Start or a pointer throw.
        await pad.locator('.mo-launch:disabled').waitFor()
      } else if (title === 'Async Chess') {
        await demo.locator('.ar-chess .ar-last').first().waitFor()
      } else {
        await pad.locator(title === 'Punching' ? '.mo-punchpad' : '.mo-balance').click()
      }
      await shot(demo, 'demo-' + title.replace(/[^a-z]/gi, ''))
      await demo.locator('.stage-wish, .stage-reveal').waitFor({ timeout: 40000 })
      console.log('Passed · demo ' + title)
    }
    await fresh('Thing-Thing Arena Classic')
    const logo = await demo.locator('.stage-ready .announcement h1').boundingBox()
    assert(logo.width > 150 && logo.height > 30)
    await play()
    await pad.locator('.tt-base').nth(1).waitFor()
    await shot(demo, 'demo-arena')
    await demo.goto(new URL('/?demo=thing', demo.url()).href)
    await ready.waitFor()
    await select.selectOption({ index: 1 })
    await play()
    await pad.locator('.tt-status').filter({ hasText: 'Zombie' }).waitFor()
    assert.equal(await pad.locator('.tt-base:visible').count(), 1)
    await fresh('Penguin’s Arena')
    await play()
    await demo.locator('.penguin-field[data-view="overhead-3d"]').waitFor()
    await pad.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
    await Promise.all([
      pad.getByText('Reloading…').waitFor({ state: 'attached' }),
      pad.getByLabel('Aim & throw').click(),
    ])
    assert.equal(await demo.evaluate(() => !!document.fullscreenElement), false)
    await shot(demo, 'demo-penguins')
    const embedded = await pad.locator('.penguin-eyes').boundingBox()
    assert(embedded.width > embedded.height && embedded.width < demo.viewportSize().width)
    await demo.goto(new URL('/?demo=penguins', demo.url()).href)
    await ready.waitFor()
    await select.selectOption({ index: 1 })
    await pad.locator('.phone-bar .role').filter({ hasText: 'Human' }).waitFor()
    await play()
    await pad.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
    await shot(demo, 'demo-penguins-human')
    await fresh('Heart Attack')
    await play()
    await demo.locator('.heart-field').waitFor()
    await pad.locator('.ha-left:not(.ha-low)').click()
    await shot(demo, 'demo-heart-genie')
    await fresh('Heart Attack')
    await select.selectOption({ index: 1 })
    await play()
    await pad.locator('.ha-jump').click()
    await pad.locator('.ha-shoot').hover()
    await demo.mouse.down()
    try {
      await pad.locator('.ha-status b').filter({ hasText: 'Reload' }).waitFor()
    } finally {
      await demo.mouse.up()
    }
    await shot(demo, 'demo-heart-human')
    console.log('Passed · Heart Attack demo, both roles and automatic reload')
    await fresh('Temple Run')
    await pad.locator('.phone-bar .role').filter({ hasText: 'Genie' }).waitFor()
    await play()
    const runner = pad.locator('.temple-pad')
    await runner.waitFor()
    const lane = await runner.boundingBox()
    const x = lane.x + lane.width / 2
    const y = lane.y + lane.height / 2
    await demo.mouse.move(x, y)
    await waitForRecovery(demo, '.temple-seat[aria-label^="Grant · Genie"]')
    await demo.mouse.down()
    await demo.mouse.move(x + 90, y)
    await demo.mouse.up()
    await demo.locator('.temple-seat[aria-label*="Grant"][aria-label*="Right"]').waitFor()
    assert.equal(await demo.locator('.temple-seat').count(), 4)
    await shot(demo, 'demo-temple')
    await demo.goto(new URL('/?demo=temple', demo.url()).href)
    await ready.waitFor()
    await select.selectOption({ index: 1 })
    await pad.locator('.phone-bar .role').filter({ hasText: 'Human' }).waitFor()
    await play()
    await runner.waitFor()
    await demo.getByLabel(/Grant.*Genie.*(Left|Right).* [1-9]\d* XP/).waitFor()
    console.log('Passed · Temple Run demo, both roles and bot steering')
    await demo.goto(new URL('/?demo=showdown', demo.url()).href)
    await ready.waitFor()
    // Measure the live animation before Playwright cancels it for the still.
    await checkGenieTiming(pad.locator('.spirit-palace :is(.genie-portrait, .genie-orbit)'), 2)
    await shot(demo, 'showdown-ready')
    await play()
    const board = pad.locator('.showdown-pad canvas')
    await board.waitFor()
    await waitForIsland(demo)
    await pad.getByRole('button', { name: 'Drop a ball' }).click({ position: { x: 100, y: 12 } })
    await pad.getByText(/45 balls/).waitFor()
    await pad.getByRole('button', { name: /Terrorize the Game/ }).click()
    await shot(demo, 'showdown-target')
    await pad.getByRole('button', { name: /Back to Pachinko/ }).click()
    await shot(demo, 'showdown-pachinko')
    await fresh('Bumper Balls 64')
    await select.selectOption({ index: 1 })
    await play()
    await pad.getByText(/You’re ball/).waitFor()
    await pad.locator('.showdown-stick').waitFor()
    const area = await board.boundingBox()
    await demo.mouse.move(area.x + 90, area.y + 125)
    await demo.mouse.down()
    await demo.mouse.move(area.x + 140, area.y + 85, { steps: 5 })
    await shot(demo, 'showdown-steer')
    await demo.mouse.up()
    console.log('Passed · Genie drops, view switching and human steering')
    await demo.goto(new URL('/?demo=nakama', demo.url()).href)
    await demo.locator('.stage-partner').waitFor()
    assert.equal(await pad.locator('.pick').count(), 3)
    await pad.locator('.pick').filter({ hasText: 'Peaches' }).click()
    await shot(demo, 'demo-partner')
    await pad.getByRole('button', { name: /Confirm partner/i }).click()
    await ready.waitFor()
    await pad.getByLabel('My wishes').click()
    await pad.getByText(/Partner: Peaches/).waitFor()
    await pad.getByLabel('Close', { exact: true }).click()
    await select.selectOption({ index: 1 })
    await pad.locator('.phone-bar strong').filter({ hasText: 'Peaches' }).waitFor()
    console.log('Passed · My Nakama partner choice and collection')
    assert.deepEqual(errors, [])
  } finally {
    await demo.close()
  }
}
