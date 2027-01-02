import { playingMusic, watchMusic } from './music.mjs'
import { checkPenguins } from './penguins.mjs'
import { strict as assert } from 'node:assert'
// The standalone demo needs the built client and settings, but no Rust room.
export async function checkDemo(browser, origin, options) {
  await Promise.all([checkRounds, checkResults].map((check) => runDemo(browser, origin, options, check)))
}

async function runDemo(browser, origin, options, check) {
  const demo = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await watchMusic(demo)
  await demo.clock.install()
  // Give each navigation fresh settings without disabling Chromium's asset cache
  // across demo rounds. Only the options fetch is synthetic.
  await demo.addInitScript((settings) => {
    const scenario = new URLSearchParams(location.search).get('demo')
    const race = settings.minigames.horseRace
    if (scenario === 'midgame')
      Object.assign(race, { trackUnits: 1, strideMs: 650, hurdles: false, genieLeadPercentPerHuman: 0 })
    if (scenario === '') {
      Object.assign(race, { trackUnits: 8, strideMs: 650 })
      settings.iq.start = 105
    }
    const fetch = window.fetch
    window.fetch = (url, init) =>
      url === '/big-orange-heads-options.json' ? Promise.resolve(Response.json(settings)) : fetch(url, init)
  }, options)
  const errors = []
  demo.on('pageerror', (e) => errors.push(String(e)))
  demo.setDefaultTimeout(14000)
  const pad = demo.frameLocator('iframe[title="Demo controller"]')
  const ready = pad.locator('.ready-cta:enabled')
  try {
    await check(demo, origin, pad, ready)
    assert.deepEqual(errors, [])
  } finally {
    await demo.close()
  }
}

// Give the bots a tick to observe the prompt, then pass the last seat's decision delay.
async function advanceBotChoices(demo) {
  await demo.clock.runFor(100)
  await demo.clock.fastForward(1400)
}

async function checkRounds(demo, origin, pad, ready) {
  await demo.goto(new URL('?demo=geen&seats=3&twist=bombs', origin).href)
  await ready.waitFor()
  const fullscreen = demo.getByRole('button', { name: 'Fullscreen', exact: true })
  await fullscreen.click()
  await demo.getByRole('button', { name: 'Exit fullscreen' }).click()
  await fullscreen.waitFor()
  assert.equal(await pad.getByRole('button', { name: /fullscreen/i }).count(), 0)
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
  assert.equal(await demo.locator('.demo-phone select option').count(), 3)
  await demo.locator('.stage-ready .perk').filter({ hasText: 'Every dash drops an extra bomb' }).waitFor()
  assert.equal(await demo.locator('.advantage').count(), 0)
  await pad.locator('.ready-moon .sticker-geen').waitFor()
  const face = await demo
    .locator('.sticker-geen .prop')
    .evaluate((prop) => getComputedStyle(prop, '::after').backgroundImage)
  assert.match(face, /genie\.webp/)
  // The short entrance can finish before the sound request completes.
  const [readySound] = await Promise.all([
    demo.waitForResponse(/\/ready-select-[1-5]-[^/]+\.webm$/),
    demo.locator('[data-flight="enter"]').waitFor(),
    ready.click(),
  ])
  assert.ok(readySound.ok())
  await demo.clock.fastForward(1900)
  const hands = [demo, pad].map((screen) => screen.locator('.cue-countdown canvas.round-count'))
  for (const hand of hands) {
    await hand.waitFor()
    const drawn = await hand.evaluate((canvas) => {
      const { width, height } = canvas
      return canvas
        .getContext('2d')
        .getImageData(0, 0, width, height)
        .data.some((v, i) => i % 4 === 3 && v > 0)
    })
    assert.ok(drawn, 'the countdown hand must be painted')
  }
  await demo.clock.fastForward(5100)
  for (const hand of hands) await hand.waitFor({ state: 'detached' })
  await pad.locator('.geen-dash').click()
  await demo.locator('.geen-field').waitFor()
  await pad.locator('.geen-monitor').waitFor()

  await demo.goto(new URL('?demo=head', demo.url()).href)
  await pad.locator('.pick.head').first().click()
  await pad.locator('.choices .action').click()
  await advanceBotChoices(demo)
  await demo.locator('.head-player strong').filter({ hasText: 'Grant' }).waitFor()
  const portrait = '.scrap-human[style*="human-orange.webp"]'
  await pad.locator('.phone-bar ' + portrait).waitFor()
  assert.equal(await pad.locator('.head-reveal').count(), 0)
  const portraitArea = demo.locator('.head-portrait')
  await portraitArea.locator('.head-hand').waitFor()
  // Scrub the CSS timeline separately from the five-second round clock.
  const showFrame = async (time) => {
    await portraitArea.evaluate((head, ms) => {
      for (const animation of head.getAnimations({ subtree: true })) {
        animation.pause()
        animation.currentTime = ms
      }
    }, time)
    await demo.clock.runFor(80)
  }
  await showFrame(1050)
  const cast = await portraitArea.evaluate((head) => {
    const painted = (selector) => {
      const canvas = head.querySelector(selector)
      return (
        Number(getComputedStyle(canvas).opacity) > 0.9 &&
        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)
      )
    }
    return [painted('.head-hand'), painted('.head-zap')]
  })
  assert.deepEqual(cast, [true, true])
  await showFrame(3900)
  assert.equal(
    await portraitArea.locator('.scrap-orange').evaluate((el) => getComputedStyle(el).opacity),
    '1',
  )
  await demo.screenshot({ path: 'test-results/big-orange-head.png', animations: 'disabled' })
  await demo.clock.fastForward(5100)
  await demo.locator('.stage-reveal').waitFor()
  const grants = await demo.locator('.reveal .grant').filter({ hasText: 'Brain Food' }).count()
  await demo.clock.fastForward(3600)
  await ready.waitFor()
  assert.equal(await demo.locator('.statblock ' + portrait).count(), 1)
  await demo.locator('.statblock').filter({ hasText: 'Grant' }).locator(portrait).waitFor()
  // Only the three human scores (0, 60 and 65) and their grants count.
  const average = Math.round((125 + 10 * grants) / 3)
  const iq = demo.locator('.score-side').last()
  assert.equal(await iq.locator('.meter-panel text').textContent(), 'Avg IQ ' + average)
  assert.equal(
    await iq
      .locator('.dot-type path')
      .last()
      .evaluate((path) => path.getAttribute('d').split('M').length - 1),
    average,
  )
  await checkBumperIntro(demo, origin, pad, ready)
  await checkPenguinMusic(demo, origin, ready)
  await checkPenguins(demo, origin, pad, ready)
  await checkOmegaHud(demo, origin, pad, ready)
}

async function checkResults(demo, origin, pad, ready) {
  await checkGains(demo, origin, ready)
  await demo.addInitScript(() => {
    const random = Math.random
    Math.random = () => window.paces?.shift() ?? random()
  })
  await checkShowdown(demo, origin, pad, ready)
  await checkDeductions(demo, origin, pad, ready)
}

export function waitForIsland(page) {
  return page.waitForFunction(() => {
    const world = document.querySelector('.game-screen .game-world:has(+ .showdown-arena)')
    const gl = world?.getContext('webgl2')
    if (!gl || gl.isContextLost()) return false
    const pixel = new Uint8Array(4)
    gl.readPixels(10, gl.drawingBufferHeight - 10, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    const [r, g, b, a] = pixel
    return a === 255 && b > g && b > r
  })
}

async function checkBumperIntro(demo, origin, pad, ready) {
  await demo.goto(new URL('?demo=showdown', origin).href)
  await ready.waitFor()
  await demo.locator('.demo-phone select').selectOption({ index: 1 })
  await ready.waitFor()
  await demo.clock.pauseAt(new Date(await demo.evaluate(() => Date.now() + 1000)))
  await ready.click()
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.locator('.game-screen .game-world').waitFor()
  await pad.locator('.showdown-field .game-world').waitFor()
  const fields = [
    demo.locator('.game-screen .showdown-arena'),
    pad.getByLabel('Drag to steer', { exact: true }),
  ]
  for (const field of fields) {
    await field.evaluate((canvas) => {
      const ctx = canvas.getContext('2d')
      const draw = ctx.drawImage.bind(ctx)
      const label = ctx.fillText.bind(ctx)
      canvas.names = new Set()
      ctx.fillText = (text, ...args) => {
        canvas.names.add(text)
        label(text, ...args)
      }
      ctx.drawImage = (image, x, y, ...args) => {
        canvas.digit = y / 16
        draw(image, x, y, ...args)
      }
    })
  }
  await demo.clock.fastForward(1900)
  await demo.clock.fastForward(650)
  await demo.clock.runFor(50)
  for (const field of fields) {
    assert.deepEqual(await field.evaluate((c) => [c.names.size, c.digit]), [1, undefined])
  }
  await demo.clock.fastForward(900)
  await demo.clock.runFor(50)
  for (const field of fields) {
    assert.deepEqual(await field.evaluate((c) => [c.names.size, c.digit]), [3, undefined])
  }
  await demo.clock.fastForward(300)
  await demo.clock.runFor(50)
  for (const screen of [demo, pad]) assert.equal(await screen.locator('.round-panel').count(), 0)
  for (const field of fields) assert.equal(await field.evaluate((c) => c.digit), 5)
  assert.equal(await pad.locator('.phone-root[inert]').count(), 1)
  await demo.screenshot({ path: 'test-results/bumper-countdown.png' })
  await demo.clock.fastForward(5000)
  await demo.clock.runFor(50)
  await pad.locator('.phone-root:not([inert]) .showdown-stick').waitFor()
  await demo.clock.resume()
}

async function checkPenguinMusic(demo, origin, ready) {
  await demo.goto(new URL('?demo=penguins', origin).href)
  await ready.waitFor()
  await demo.locator('.room-mark').click()
  const start = await playingMusic(demo, 'metallic-madness')
  await demo.clock.pauseAt(new Date(await demo.evaluate(() => Date.now() + 1000)))
  await ready.click()
  await demo.clock.fastForward(1900)
  await demo.locator('.cue-countdown').waitFor()
  assert.equal(await playingMusic(demo, 'metallic-madness'), start)
  await demo.clock.fastForward(5100)
  await demo.locator('.cue-countdown').waitFor({ state: 'detached' })
  assert.equal(await playingMusic(demo, 'metallic-madness'), start)
  await demo.clock.resume()
  const player = demo.frameLocator('iframe')
  await player.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
  assert.equal(await player.locator('.penguin-stick:visible').count(), 2)
}

async function checkOmegaHud(demo, origin, pad, ready) {
  await demo.goto(new URL('?demo=omega-wishes', origin).href)
  await ready.click()
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.locator('.game-screen .heart-field').evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const draw = ctx.fillText.bind(ctx)
    window.fightLabels = new Set()
    window.runnerSizes = new Map()
    ctx.fillText = (text, ...args) => {
      window.fightLabels.add(text)
      if (['Peaches', 'Olive', 'Pip'].includes(text)) window.runnerSizes.set(text, parseFloat(ctx.font))
      draw(text, ...args)
    }
  })
  await demo.clock.fastForward(1900)
  await demo.clock.runFor(150)
  for (const screen of [demo, pad]) assert.equal(await screen.locator('.cue-countdown').count(), 0)
  const sizes = () => demo.evaluate(() => [...window.runnerSizes.values()])
  assert.deepEqual(await sizes(), [42, 42, 42])
  await demo.clock.fastForward(1550)
  await demo.clock.runFor(100)
  for (const screen of [demo, pad]) {
    const cue = screen.locator('.cue-countdown')
    await cue.waitFor()
    assert.deepEqual(
      await cue.evaluate((el) => {
        const style = getComputedStyle(el)
        return [style.backgroundImage, style.backgroundColor, style.backdropFilter]
      }),
      ['none', 'rgba(0, 0, 0, 0)', 'none'],
    )
  }
  const hand = await demo.locator('.cue-countdown .round-count').boundingBox()
  const field = await demo.locator('.game-screen .heart-field').boundingBox()
  assert.ok(hand.y + hand.height < field.y + field.height * 0.67, 'Countdown covers a runner name')
  assert.deepEqual(await sizes(), [22, 22, 22])
  await pad.locator('.phone-bar .round-count').waitFor()
  await demo.clock.fastForward(5100)
  await pad.locator('.ha-left').click()
  // Let the runners empty their first magazines while the Genie slams.
  for (let i = 0; i < 45; i++) await demo.clock.fastForward(100)
  assert.deepEqual(await sizes(), [22, 22, 22])
  const labels = await demo.evaluate(() => [...window.fightLabels])
  for (const label of ['HEALTH', 'ENERGY', 'Peaches', 'Olive', 'Pip', 'RELOAD'])
    assert.ok(labels.includes(label), 'Missing Omega Genie label: ' + label)
  assert.ok(!labels.some((text) => /SLAM|×4|4×/.test(text)))
  // The moving field is transparent over the puppet. Both layers must still
  // cover the same stage after resizing, with their own artwork intact.
  await demo.setViewportSize({ width: 1100, height: 680 })
  await demo.clock.fastForward(100)
  const layers = await demo.locator('.game-screen .heart-stage canvas').evaluateAll((canvases) =>
    canvases.map((canvas) => {
      const { width, height } = canvas
      const data = canvas.getContext('2d').getImageData(0, 0, width, height).data
      return { width, height, painted: data.some((v, i) => i % 4 === 3 && v > 0) }
    }),
  )
  assert.equal(layers.length, 2)
  assert.deepEqual(layers[0], layers[1])
  assert.ok(layers[0].painted && layers[0].width < 1600)
  await demo.setViewportSize({ width: 1280, height: 720 })
  await demo.clock.fastForward(100)
  await demo.screenshot({ path: 'test-results/omega-hud.png' })
}

async function trackIqSounds(demo) {
  await demo.evaluate(() => {
    window.strikes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, ...args) {
      if (document.querySelector('.iq-recap[data-stage="hit"]')) {
        // Decoding can shift the rounded duration by a millisecond at different sample rates.
        const ms = Math.round(this.buffer.duration * 1000)
        const duration = Math.abs(ms - 587) <= 1 ? 587 : ms
        window.strikes.push({ duration, at: when - offset })
      }
      return start.call(this, when, offset, ...args)
    }
  })
}

async function checkGains(demo, origin, ready) {
  await demo.goto(new URL('?demo=geen&seats=3', origin).href)
  await ready.waitFor()
  // Fix the bots' opening delay and let them fill the hive against an idle Queen.
  await demo.evaluate(() => {
    Math.random = () => 0.25
  })
  await ready.click()
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.clock.pauseAt(new Date(await demo.evaluate(() => Date.now() + 300)))
  await demo.clock.fastForward(1900)
  await demo.clock.fastForward(5100)
  const winner = demo.locator('.match .cue-result')
  for (let i = 0; i < 300 && !(await winner.count()); i++) await demo.clock.fastForward(100)
  assert.match(await winner.textContent(), /Humans win/)
  await demo.clock.fastForward(5200)
  const scene = demo.locator('.heart-loss .loss-scene')
  await scene.waitFor()
  assert.equal(await scene.locator('.loss-heart').count(), 2)
  await demo.clock.fastForward(4000)
  await demo.clock.runFor(100)
  const recap = demo.locator('.iq-recap')
  // Advance frame by frame so the recap can load and decode its clips before the first hit.
  await demo.clock.runFor(2100)
  assert.equal(await recap.getAttribute('data-stage'), 'reason')
  assert.equal((await recap.locator('h2').textContent()).trim(), 'Berries Deposited')
  await trackIqSounds(demo)
  await demo.clock.runFor(600)
  assert.equal(await recap.getAttribute('data-stage'), 'hit')
  const animations = await recap.evaluate((panel) => [
    getComputedStyle(panel, '::after').animationName,
    getComputedStyle(panel.querySelector('.iq-stage')).animationName,
    getComputedStyle(panel.querySelector('[data-change="gain"]')).animationName,
    getComputedStyle(panel.querySelector('[data-hit] .scrap')).animationName,
    getComputedStyle(panel.querySelector('[data-hit] .iq-bank')).animationName,
  ])
  assert.deepEqual(animations, ['iq-flare', 'iq-shock', 'iq-pulse', 'iq-kick', 'iq-strike'])
  const digits = recap.locator('.iq-digits title')
  const gains = await digits.allTextContents()
  assert.ok(gains.every((n) => n.startsWith('+')))
  const points = gains.map(Number)
  const singles = Math.max(0, ...points.filter((n) => n <= 5))
  const bursts = points.some((n) => n > 5) ? [685] : []
  assert.deepEqual(await demo.evaluate(() => window.strikes.map((s) => s.duration).sort()), [
    ...Array(singles).fill(587),
    ...bursts,
  ])
  assert.equal(
    gains.reduce((total, n) => total + Number(n), 0),
    10,
  )
  await demo.clock.fastForward(800)
  assert.deepEqual(
    await digits.allTextContents(),
    gains.map((n) => String(100 + Number(n))),
  )
  await demo.clock.resume()
}

async function checkShowdown(demo, origin, pad, ready) {
  // With one heart left, equally paced horses let the humans' speed wishes win.
  await demo.goto(new URL('?demo=midgame', origin).href)
  await ready.click()
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.clock.fastForward(1900)
  await advanceBotChoices(demo)
  await demo.locator('.ar-paddock').filter({ hasText: '3 / 4 picked' }).waitFor()
  await demo.evaluate(() => {
    window.paces = Array(32).fill(0.25)
  })
  await pad.locator('.ar-pick').first().click()
  await pad.locator('.ar-book').waitFor()
  await demo.clock.fastForward(1100)
  await demo.locator('.cue-result').filter({ hasText: 'Humans win' }).waitFor()
  await demo.evaluate(() => {
    delete window.paces
  })
  await demo.clock.fastForward(5200)
  await demo.clock.fastForward(4200)
  assert.equal(await demo.locator('.iq-recap').count(), 0)
  for (const screen of [demo, pad]) {
    await screen.locator('.showdown-splash h1').filter({ hasText: 'Genie showdown' }).waitFor()
  }
  assert.equal(await pad.locator('.choices, .ready-cta, [aria-label="My wishes"]').count(), 0)
  await demo.screenshot({ path: 'test-results/showdown-splash.png', animations: 'disabled' })
  await demo.clock.fastForward(3100)
  await demo.locator('[data-flight="return"]').waitFor()
  await demo.clock.fastForward(1900)
  await ready.waitFor()
  assert.equal(await pad.locator('.choices, [aria-label="My wishes"]').count(), 0)
  const stage = demo.locator('.stage-showdownReady')
  await stage.locator('.preview-screen :is(.game-world, .temple-seat[aria-label])').first().waitFor()
  await demo.clock.fastForward(7100)
  await stage.locator('.preview-label i:nth-child(2)[data-active]').waitFor()
}

async function checkDeductions(demo, origin, pad, ready) {
  await demo.goto(new URL('?demo', origin).href)
  const overflow = demo.locator('.score-side .iq-overflow')
  assert.equal(await overflow.evaluate((path) => path.getAttribute('d').split('M').length - 1), 5)
  await ready.click()
  await playingMusic(demo, 'baiana')
  await demo.locator('[data-flight="enter"]').waitFor()
  await demo.clock.fastForward(1900)
  const genie = pad.locator('.ar-pick')
  await genie.first().waitFor()
  assert.equal(await genie.count(), 3)
  await pad.getByText('Predict last place').waitFor()
  await advanceBotChoices(demo)
  await demo.locator('.ar-paddock').filter({ hasText: '3 / 4 picked' }).waitFor()
  await demo.evaluate(() => {
    window.paces = [0.95, 0.1, 0.4, 0.6, ...Array(12).fill(0.25)]
  })
  await genie.first().click()
  await pad.locator('.ar-book').getByText('Epona').waitFor()
  // Freeze the clock before the race finishes so rendering delays cannot skip a signed readout.
  await demo.clock.pauseAt(new Date(await demo.evaluate(() => Date.now() + 500)))
  await demo.clock.fastForward(7000)
  await demo.locator('.ar-result-board[aria-label*="Correct last-place pick"]').waitFor()
  await pad.locator('.cue-result .genie-gain').filter({ hasText: '+5 Genieousness · 15 total' }).waitFor()
  await demo.clock.runFor(5200)
  await demo.waitForFunction(() => window.winCues.length > 0)
  const cues = await demo.evaluate(() => window.winCues)
  assert.equal(cues.length, 1)
  assert.ok(cues[0].duration > 41)
  await demo.waitForFunction(() => window.loops.at(-1).stopped)
  const genieMeter = demo.locator('.cue-result').getByRole('meter', { name: 'Genie’s Genieousness' })
  assert.equal(await genieMeter.getAttribute('aria-valuetext'), '10 Genieousness')
  assert.ok(await genieMeter.isVisible())
  assert.equal(await demo.getByRole('meter').count(), 1)
  const hover = demo.locator('.genie-meter')
  const motion = (el) =>
    el.evaluate((node) => {
      const style = getComputedStyle(node)
      return [style.animationName, style.animationDuration]
    })
  assert.deepEqual(await motion(hover), ['iq-hover', '1s'])
  await demo.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal((await motion(hover))[0], 'none')
  await demo.emulateMedia({ reducedMotion: 'no-preference' })
  await demo.clock.runFor(1000)
  assert.equal(await genieMeter.getAttribute('aria-valuetext'), '+5 Genieousness')
  assert.deepEqual(await motion(genieMeter), ['iq-pulse', '0.8s'])
  await demo.clock.runFor(800)
  assert.equal(await genieMeter.getAttribute('aria-valuetext'), '15 Genieousness')
  await demo.screenshot({ path: 'test-results/genie-meter.png', animations: 'disabled' })
  await demo.clock.fastForward(1000)
  await demo.clock.runFor(100)
  const recap = demo.locator('.iq-recap')
  await recap.waitFor()
  await trackIqSounds(demo)
  const entrance = () =>
    recap.evaluate((panel) => {
      const field = getComputedStyle(panel.closest('.match'))
      const board = getComputedStyle(panel.querySelector('.iq-stage'))
      return [
        field.animationName,
        field.animationDelay,
        board.animationName,
        board.animationDuration,
        board.animationDelay,
      ]
    })
  assert.deepEqual(await entrance(), ['iq-rumble', '0.25s', 'iq-slam, iq-hover', '0.5s, 1.5s', '0s, 0.5s'])
  await demo.emulateMedia({ reducedMotion: 'reduce' })
  assert.deepEqual(await entrance(), ['none', '0s', 'none', '0s', '0s'])
  await demo.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await demo.getByRole('meter').count(), 3)
  assert.equal(await pad.locator('.iq-recap').count(), 0)
  assert.equal(await recap.locator('h1').textContent(), 'Results')
  assert.match(await recap.locator('footer').textContent(), /Wishes/)
  const tally = async (ms, stage, label, score) => {
    await demo.clock.runFor(ms)
    assert.equal(await recap.getAttribute('data-stage'), stage)
    assert.equal((await recap.locator('h2').textContent()).trim(), label)
    const readings = await recap
      .getByRole('meter')
      .evaluateAll((meters) =>
        meters.map((el) => [
          el.querySelector('.iq-digits title').textContent,
          el.getAttribute('aria-valuetext'),
        ]),
      )
    assert.deepEqual(readings, Array(3).fill([String(score), score + ' IQ']))
  }
  assert.deepEqual(await recap.locator('.iq-digits title').allTextContents(), Array(3).fill('105'))
  await tally(2100, 'reason', 'Horse lost', 105)
  const grid = await recap
    .locator('.iq-bank')
    .first()
    .evaluate((bank) => {
      const { width, height } = bank.viewBox.baseVal
      const { x, y, height: span } = bank.querySelector('.iq-overflow').getBBox()
      return { width, height, column: Math.floor(x), firstRow: y, lastRow: y + span }
    })
  assert.deepEqual(grid, { width: 20, height: 5, column: 0, firstRow: 0.5, lastRow: 4.5 })
  const banks = await recap
    .locator('.iq-bank')
    .evaluateAll((banks) =>
      banks.map((bank) =>
        [...bank.querySelectorAll('path')]
          .slice(1)
          .map((path) => [getComputedStyle(path).stroke, path.getAttribute('d').split('M').length - 1]),
      ),
    )
  assert.deepEqual(
    banks,
    Array(3).fill([
      ['rgb(255, 174, 38)', 95],
      ['rgb(56, 239, 120)', 5],
    ]),
  )
  assert.equal(await recap.locator('.iq-gauge > svg').count(), 6)
  assert.equal(await recap.locator('.iq-ticket b').count(), 0)
  await tally(600, 'hit', 'Horse lost', -5)
  await tally(800, 'hit', 'Horse lost', 100)
  const strikes = await demo.evaluate(() => window.strikes)
  assert.deepEqual(
    strikes.map((s) => s.duration),
    Array(5).fill(587),
  )
  assert.deepEqual(
    strikes.map((s) => Math.round((s.at - strikes[0].at) * 1000)),
    [0, 150, 300, 450, 600],
  )
  assert.equal(await recap.locator('.iq-overflow').count(), 0)
  await tally(500, 'reason', 'Last place predicted', 100)
  await tally(1400, 'hit', 'Last place predicted', 95)
  await tally(500, 'reason', 'Humans lost', 95)
  const meter = recap.getByRole('meter').first()
  await meter.evaluate((el) => {
    window.readings = []
    const observer = new MutationObserver(() => {
      const digits = Number(el.querySelector('.iq-digits title').textContent)
      const lamps = el.querySelector('.iq-bank path:last-child').getAttribute('d').split('M').length - 1
      window.readings.push([digits, lamps])
      if (lamps === 80) observer.disconnect()
    })
    observer.observe(el, { attributes: true, attributeFilter: ['aria-valuenow'] })
  })
  await tally(600, 'hit', 'Humans lost', -15)
  await tally(800, 'hit', 'Humans lost', 80)
  assert.deepEqual(await demo.evaluate(() => window.strikes.map((s) => s.duration)), [
    ...Array(10).fill(587),
    685,
  ])
  const readings = await demo.evaluate(() => window.readings)
  assert.ok(readings.some(([n, lamps]) => n === -15 && lamps < 95 && lamps > 80))
  assert.ok(
    readings.every(
      ([n, lamps], i) => n === -15 && (95 - lamps) % 3 === 0 && (!i || lamps < readings[i - 1][1]),
    ),
  )
  assert.deepEqual(readings.at(-1), [-15, 80])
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
}
