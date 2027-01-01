// Integrated browser checks against the real Rust server, HTTPS and WebRTC.
// The only test overrides are the host's RNG and its fetched playtest settings.
import { chromium } from 'playwright'
import { checkMask, checkMaskMotion } from './genie.mjs'
import { checkDemo, waitForIsland } from './demo.mjs'
import { checkPenguins } from './penguins.mjs'
import { checkTemple } from './temple.mjs'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
import { readFile, mkdir } from 'node:fs/promises'

const port = process.env.GAME_TEST_PORT || '19545'
const localOnly = process.env.BOH_LOCAL_ONLY === '1'
const url = (localOnly ? 'http' : 'https') + '://127.0.0.1:' + port
const binary = fileURLToPath(
  new URL(
    '../server/target/debug/orange-host' + (process.platform === 'win32' ? '.exe' : ''),
    import.meta.url,
  ),
)
const server = spawn(binary, [...(localOnly ? ['--http'] : []), '--port', port, '--ip', '127.0.0.1'], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
const errors = []
try {
  await once(server.stdout, 'data')
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch()
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
  if (localOnly)
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'RTCPeerConnection', { value: undefined })
    })
  await ctx.addInitScript(() => {
    if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = async () => 'granted'
  })
  ctx.setDefaultTimeout(14000)
  const defaults = JSON.parse(
    await readFile(new URL('../spec/big-orange-heads-options.json', import.meta.url), 'utf8'),
  )
  let fullCatalog = false
  let iq = 1
  let popup
  async function tab(width, height) {
    const page = await ctx.newPage()
    page.on('pageerror', (e) => {
      errors.push(String(e))
      console.error(e)
    })
    await page.setViewportSize({ width, height })
    return page
  }
  async function shot(p, name) {
    await p.evaluate(() => document.fonts.ready.then(() => true))
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(overflow <= 1, name + ' is wider than the viewport by ' + overflow)
    await p.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' })
  }
  const host = await tab(1280, 720)
  await host.addInitScript(() => {
    window.roll = 0.67
    window.browserRandom = Math.random
    Math.random = () => window.paces?.shift() ?? window.roll
  })
  await host.route('**/big-orange-heads-options.json', async (route) => {
    const config = structuredClone(defaults)
    config.startingStats.iq = iq
    config.wheel.spinSeconds = 0.18
    if (fullCatalog) config.wheel.disabled = []
    config.popups.chancePerPlayerPercent = 0
    config.minigames.asyncChess.durationSeconds = 2
    config.minigames.thingThing.durationSeconds = 5
    config.minigames.punching.durationSeconds = 1.5
    config.minigames.dontSpill.durationSeconds = 1.8
    config.minigames.horseRace.trackUnits = 6
    config.minigames.horseRace.strideMs = 850
    if (popup === 'dragon') config.startingStats.gold = config.balance.dragonPriceGold
    else if (popup) {
      config.popups.checkIntervalSeconds = 0.2
      config.popups.chancePerPlayerPercent = 100
      for (const item of Object.values(config.popups)) {
        if (typeof item === 'object') item.weight = 0
      }
      config.popups[popup].weight = 1
      config.popups.confusingColorTap.responseSeconds = 8
    }
    await route.fulfill({ json: config })
  })
  await host.goto(url)
  assert.equal(await host.locator('.game-version').textContent(), process.env.VITE_GAME_VERSION || 'v0.0.0')
  const phones = []
  const palace = host.locator('.cloud-palace')
  const jumbotron = host.locator('.jumbotron')
  const checkScoreboard = async () => {
    await palace.waitFor()
    await jumbotron.locator('.forum-rope').waitFor()
    assert.equal(await jumbotron.locator('.forum-face .forum-marquee').count(), 2)
    const sign = await jumbotron.boundingBox()
    const tickets = await host.locator('.roster').boundingBox()
    assert.ok(sign.x + sign.width < tickets.x)
    assert.equal(await host.locator('.statblock').count(), phones.length)
  }
  await palace.waitFor()
  const qr = host.locator('.qr img')
  await qr.waitFor()
  await host.evaluate(() => document.fonts.ready.then(() => true))
  assert.equal(await host.locator('.topline .lucide-wifi, .invitation p, .invitation .copy').count(), 0)
  assert.notEqual(await qr.evaluate((img) => getComputedStyle(img).clipPath), 'none')
  const atRest = await qr.boundingBox()
  const moon = palace.locator('.copper-moon')
  const before = await moon.boundingBox()
  await host.mouse.move(20, 360)
  await host.locator('.backdrop-camera .layers').evaluate(async (sky) => {
    await Promise.all(sky.getAnimations().map((motion) => motion.finished))
  })
  assert.ok((await moon.boundingBox()).x > before.x)
  assert.deepEqual(await qr.boundingBox(), atRest)
  assert.equal(await jumbotron.count(), 0)
  await checkMaskMotion(host)
  const music = host.locator('audio[loop]')
  const playing = () =>
    host.waitForFunction(() => {
      const track = document.querySelector('audio')
      return track && !track.paused && track.currentTime > 0
    })
  await host.locator('.room-mark').click()
  await playing()
  await host.getByRole('button', { name: 'Mute lobby music', exact: true }).click()
  assert.ok(await music.evaluate((track) => track.paused))
  await host.reload()
  await host.getByRole('button', { name: 'Unmute lobby music' }).waitFor()
  await qr.waitFor()
  await host.locator('.room-mark').click()
  assert.ok(await music.evaluate((track) => track.paused))
  await host.getByRole('button', { name: 'Unmute lobby music' }).click()
  await playing()
  const mac = await tab(1280, 720)
  await mac.goto(url + '/?muted')
  const unmute = mac.getByRole('button', { name: 'Unmute game audio' })
  await unmute.waitFor()
  await mac.locator('.room-mark').click()
  assert.ok(await mac.locator('audio').evaluate((track) => track.paused))
  await unmute.click()
  await mac.waitForFunction(() => !document.querySelector('audio').paused)
  await mac.reload()
  await unmute.waitFor()
  assert.ok(await mac.locator('audio').evaluate((track) => track.paused))
  await mac.close()
  await shot(host, 'lobby')
  await checkDemo(host, shot)
  // Readers should announce each cutout headline once as complete words.
  await host.getByRole('heading', { name: 'Big Orange Heads', exact: true }).waitFor()
  await host.getByRole('heading', { name: 'Scan to join', exact: true }).waitFor()
  assert.equal(await host.locator('.masthead .cut-letter').count(), 14)
  assert.equal(await host.locator('img[src^="/art/"]').count(), 0)
  await host.getByRole('button', { name: 'How to play' }).click()
  const rules = host.getByRole('dialog', { name: 'How to play' })
  assert.match(await rules.innerText(), /100 (shared )?Genieousness/)
  await rules.getByRole('button', { name: 'Got it' }).click()
  await host.getByLabel('Connections').click()
  const link = await host.locator('.join-link').innerText()
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  async function join(name) {
    const p = await tab(390, 844)
    phones.push(p)
    await p.goto(link)
    if (name === 'Peaches') await shot(p, 'mobile-join')
    await p.locator('#name').fill(name)
    await p.locator('form button:not(.secondary)').click()
    await p.waitForSelector('.buzz')
    await p.locator('.buzz').click()
    return p
  }
  const status = host.locator('.players [role="status"]')
  assert.equal(await status.innerText(), '3–8 players')
  const human = await join('Peaches')
  for (const selector of ['.seat-count', '.seat-no', '.seated b'])
    assert.match(
      await host
        .locator(selector)
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily),
      /Orange Hand/,
    )
  assert.equal(await status.innerText(), '2 more players needed')
  assert.equal(await human.locator('audio').count(), 0)
  await join('Olive')
  const startLabelOpacity = () =>
    host.locator('.start > span').evaluate((label) => Number(getComputedStyle(label).opacity))
  assert(await host.locator('.start').isDisabled())
  assert((await startLabelOpacity()) < 1, 'Mute the cutout letters while the lobby waits for players')
  assert.equal(await status.innerText(), '1 more player needed')
  const genie = await join('Grant')
  await host.waitForSelector('.start:enabled')
  assert.equal(await status.innerText(), '')
  assert.equal(await startLabelOpacity(), 1)
  assert.equal(await genie.getByRole('button', { name: 'Start game' }).count(), 0)
  await human.getByRole('button', { name: 'Start game' }).click()
  await Promise.all(phones.map((p) => p.waitForSelector('.ready-cta:enabled')))
  await checkScoreboard()
  await toLobby()
  console.log('Passed · two phones wait, three reach Ready')
  await genie.locator('.mask-picker').waitFor()
  assert.equal(await genie.locator('.mask-picker button').count(), 8)
  const glow = (canvas) => canvas.evaluate((node) => getComputedStyle(node).color)
  const trails = host.locator('.genie-trails')
  const opal = await glow(trails)
  await genie.getByRole('button', { name: 'Drama', exact: true }).click()
  await genie.getByRole('button', { name: 'Drama', pressed: true }).waitFor()
  await human.locator('.mask-picker button[aria-label="Drama"]:disabled').waitFor()
  await host.locator('.hero .genie-face[data-mask="bejeweled"]').waitFor()
  assert.equal(await glow(trails), opal)
  await genie.locator('.buzz .genie-face[data-mask="bejeweled"]').waitFor()
  await genie.reload()
  await genie.getByRole('button', { name: 'Drama', exact: true, pressed: true }).waitFor()
  await shot(genie, 'mask-picker')
  await join('Pip')
  await host.getByLabel('Connections').click()
  const peers = host.locator('.network-row')
  await peers.filter({ hasText: /Peaches.*1 wave\b/s }).waitFor()
  await peers.filter({ hasText: /Grant.*0 waves\b/s }).waitFor()
  await peers
    .filter({ hasText: /ms RTT/ })
    .nth(3)
    .waitFor()
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  const humans = phones.filter((p) => p !== genie)
  assert(await host.locator('.start').isEnabled())
  assert.equal(await startLabelOpacity(), 1)
  const lobbyTrack = await music.elementHandle()
  await host.locator('.start').click()
  await music.waitFor({ state: 'detached' })
  assert.ok(await lobbyTrack.evaluate((track) => track.paused))
  await lobbyTrack.dispose()
  const waitReady = () => Promise.all(phones.map((p) => p.waitForSelector('.ready-cta:enabled')))
  async function checkField() {
    assert.equal(await host.locator('.scores, .statblock, .cloud-palace').count(), 0)
    assert.deepEqual(await host.locator('.game-screen').boundingBox(), { x: 0, y: 0, ...host.viewportSize() })
  }
  const play = async () => {
    await waitReady()
    await checkScoreboard()
    await Promise.all(phones.map((p) => p.locator('.ready-cta').click()))
    // Allow for the entrance and countdown while all five views initialize 3D on one machine.
    await host.waitForSelector('.match:not(:has([data-flight], .round-panel)) > .game-screen:not([hidden])', {
      timeout: 25000,
    })
    await checkField()
  }
  const choose = async (p, index = 0) => {
    await p.locator('.pick').nth(index).click()
    await p.locator('.choices .action').click()
  }
  await play()
  await human.getByRole('heading', { name: 'Playing the Ponies', exact: true }).waitFor()
  assert.ok(await host.getByRole('region', { name: 'Playing the Ponies', exact: true }).isVisible())
  const race = host.locator('.ar-broadcast')
  const pickHorses = async () => {
    await host.evaluate(() => {
      window.paces = [0, 0.98, 0.8, 0.9, ...Array(12).fill(0.25)]
    })
    await Promise.all(phones.map((p) => p.locator('.ar-pick').first().click()))
  }
  await host.locator('.ar-paddock').waitFor()
  assert.equal(await host.locator('.ar-card').count(), 4)
  await genie.getByRole('button', { name: 'Pick #2 Ganondorf’s Horse' }).waitFor()
  assert.equal(await genie.locator('.ar-pick').count(), 1)
  assert.equal(await human.locator('.ar-pick').count(), 3)
  assert.equal(await human.getByRole('button', { name: /Ganondorf’s Horse/ }).count(), 0)
  await shot(host, 'horse-paddock')
  await shot(genie, 'genie-horse')
  const background = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundImage)
  assert.match(await background(genie.locator('.phone-bar .scrap-genie')), /masks\/drama\/genie\.webp/)
  assert.match(await background(human.locator('.phone-bar .scrap-human')), /human\.webp/)
  assert.match(await background(genie.locator('.ar-steed')), /race\/ganondorf\.webp/)
  assert.match(await background(human.locator('.ar-steed').first()), /race\/runners\.png/)
  await shot(human, 'mobile-horse')
  await human.setViewportSize({ width: 568, height: 320 })
  await shot(human, 'short-horse')
  await human.setViewportSize({ width: 390, height: 844 })
  await pickHorses()
  await human.waitForSelector('.ar-tag:text("1 / 6")')
  assert.equal((await race.getAttribute('aria-label')).split('/6').length - 1, 4)
  await host.waitForFunction(() => {
    const screen = document.querySelector('.ar-broadcast')
    return screen?.getContext('2d').getImageData(480, 160, 1, 1).data[3] === 255
  })
  await human.reload()
  await human.locator('.ar-book').getByText('Sakura Dash').waitFor()
  assert.equal(await human.locator('.ar-pick').count(), 0)
  assert.ok((await human.locator('.ar-meter').evaluate((el) => el.value)) >= 1)
  const resultBoard = host.locator('.ar-result-board')
  await resultBoard.waitFor()
  assert.match(await resultBoard.getAttribute('aria-label'), /^Sakura Dash won in .*s\. #1 Sakura Dash 6\/6/)
  await shot(host, 'horse-results')
  await host.waitForSelector('.round-palace:not([data-flight]) .stage-wish')
  await host.locator('.stage-wish [data-mood="tragedy"]').waitFor()
  await genie.locator('.choices').waitFor()
  const drama = await glow(host.locator('.stage-wish .genie-smoke'))
  assert.notEqual(drama, opal)
  await checkScoreboard()
  assert.equal(
    await host.locator('.score-message .dot-type').last().textContent(),
    '0/' + phones.length + ' locked in',
  )
  const roster = await host.locator('.roster').boundingBox()
  assert.ok(roster.y > host.viewportSize().height / 2)
  assert.equal(await host.locator('.statblock .stats b').count(), phones.length * 7)
  await choose(genie)
  await human.locator('.pick.head').nth(1).click()
  await human.waitForTimeout(120)
  await human.reload()
  await human.waitForSelector('.pick.head[aria-pressed=true]')
  assert.equal(await human.locator('.pick.head').nth(1).getAttribute('aria-pressed'), 'true')
  assert.match(await human.locator('.iq-shift').innerText(), /-1/)
  await shot(human, 'zero-iq')
  await human.setViewportSize({ width: 320, height: 568 })
  await shot(human, 'short-head')
  await human.setViewportSize({ width: 390, height: 844 })
  await human.locator('.choices .action').click()
  await Promise.all(humans.slice(1).map((p) => choose(p)))
  await host.waitForSelector('.victory')
  assert.match(await host.locator('.victory h1').innerText(), /grant\s+wins/i)
  for (const page of [host, human, genie]) {
    await checkMask(page.locator('.genie-face[data-mask="drama"][data-mood="comedy"]'))
    assert.equal(await glow(page.locator('.genie-smoke')), drama)
  }
  await shot(genie, 'winner-phone')
  await palace.waitFor()
  assert.equal(await jumbotron.count(), 0)
  await shot(host, 'winner')
  console.log('Passed · restored a horse pick and draft, resolved immediate Genie victory')
  iq = 100
  await host.locator('.replay button').first().click()
  await waitReady()
  await genie.locator('.phone-bar').getByRole('img', { name: 'IQ' }).waitFor()
  assert.match(await genie.locator('.phone-bar .role').innerText(), /\b100\b/)
  const vote = async () => {
    await host.locator('.stage-wish').waitFor()
    // The losing Genie picks directly. Other seats leave the vote immediately.
    await choose(genie)
  }
  for (let n = 1; n <= 2; n++) {
    await play()
    await pickHorses()
    await human.waitForSelector('.pick')
    const tag = host.locator('.stage-wish .tag')
    await tag.waitFor()
    assert.equal(await tag.textContent(), n === 1 ? 'Humans won the round' : 'Humans won the set')
    assert.deepEqual(await host.locator('.score-side .team-panel .dot-type').allTextContents(), [
      '0',
      String(n),
    ])
    if (n === 1) await shot(human, 'wishes')
    else await shot(host, 'set-win')
    await Promise.all(humans.map((p) => choose(p)))
    if (n === 1) await vote()
    await host.waitForSelector('.stage-reveal')
  }
  await host.waitForSelector('.stage-ready')
  assert.match(await host.locator('.room-mark').innerText(), /Set 2/i)
  await human.getByLabel('My wishes').click()
  await shot(human, 'wish-collection')
  assert.match(await human.locator('dialog').innerText(), /[1-3]× /)
  assert.equal(await human.getByRole('dialog').getByRole('button').count(), 1)
  await human.getByLabel('Close', { exact: true }).click()
  console.log('Passed · rematch, 2–0 set, votes, same game')
  async function toLobby() {
    await host.getByRole('button', { name: 'Lobby', exact: true }).click()
    await host.locator('dialog .action').click()
    await host.waitForSelector('.start')
  }
  await toLobby()
  await playing()
  // Enable the full catalog for the individual game checks and Punching showdown.
  fullCatalog = true
  for (const [name, roll] of [
    ['chess', 0.11],
    ['throw', 0.21],
    ['arena', 0.31],
    ['penguins', 0.46],
    ['liquid', 0.69],
    ['punch', 0.81],
  ]) {
    await host.evaluate((n) => {
      window.roll = n
    }, roll)
    if (name === 'punch') {
      await phones[3].getByRole('button', { name: 'Japanese Oni', exact: true }).click()
      await phones[3].getByRole('button', { name: 'Japanese Oni', exact: true, pressed: true }).waitFor()
    }
    await host.locator('.start').click()
    if (name === 'throw') {
      await human.setViewportSize({ width: 320, height: 568 })
      await waitReady()
      const ready = await human.locator('.ready-cta').boundingBox()
      const motion = await human.locator('.mo-mode').boundingBox()
      assert(motion.y + motion.height < ready.y)
      await shot(human, 'small-ready')
      await human.setViewportSize({ width: 390, height: 844 })
    }
    if (name === 'arena') {
      // Observe the real Web Audio source through the countdown, reconnect and result.
      await host.evaluate(() => {
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
          start.apply(this, args)
          if (!this.loop) return
          AudioBufferSourceNode.prototype.start = start
          window.arenaMusic = { source: this, early: !!document.querySelector('.cue-countdown') }
          this.addEventListener('ended', () => (window.arenaMusic.ended = true))
        }
      })
    }
    await play()
    if (name === 'chess') {
      assert.match(await background(host.locator('.ar-chess .ar-cutout')), /\/chess\.webp/)
      await human.locator('.ar-square').nth(16).click()
      await human.locator('.ar-square').nth(24).click()
    } else if (name === 'throw') {
      for (const p of phones) {
        await p.locator('.phone-root:not([inert]) .mo-launch').waitFor()
        await p.evaluate(() =>
          window.dispatchEvent(
            Object.assign(new Event('devicemotion'), {
              acceleration: { x: 0, y: 0, z: 5 },
              accelerationIncludingGravity: { x: 0, y: 0, z: 14.8 },
            }),
          ),
        )
        await p.locator('.mo-call').filter({ hasText: 'Launched' }).waitFor()
      }
    } else if (name === 'arena') {
      await host.locator('.thing-canvas').waitFor()
      await host.waitForFunction(() => window.arenaMusic?.source.context.state === 'running')
      assert.equal(await host.evaluate(() => window.arenaMusic.early), false)
      const shooter = phones[1]
      await shooter.locator('.tt-base').nth(1).waitFor()
      await shooter.locator('.tt-health').filter({ hasText: 'Health: 100/100' }).waitFor()
      assert(await host.evaluate(async () => (await document.fonts.load('18px "Arena HUD"')).length > 0))
      await human.locator('.tt-status').filter({ hasText: 'Zombie' }).waitFor()
      assert.equal(await human.locator('.tt-health').isVisible(), false)
      await shot(shooter, 'mobile-arena-genie')
      await human.reload()
      await human.locator('.tt-status').filter({ hasText: 'Zombie' }).waitFor()
      assert.ok(await host.evaluate(() => !window.arenaMusic.ended))
      await shooter.keyboard.down('a')
      await shooter.locator('.tt-status').filter({ hasText: 'SMG' }).waitFor()
      await shooter.keyboard.up('a')
    } else if (name === 'penguins') {
      await checkPenguins(host, phones, shot)
    } else if (name === 'liquid') {
      const glass = await background(host.locator('.mo-genie .mo-cup'))
      assert.match(glass, /\/glass\.webp/)
      for (const phone of phones) {
        assert.equal(await background(phone.locator('.mo-balance .mo-cup')), glass)
        assert.equal(await background(phone.locator('.mo-balance .mo-dot')), 'none')
      }
      await human.locator('.mo-balance').click()
    } else {
      // This roll makes Pip the Genie. Grant still has Drama saved as a human.
      assert.match(await background(host.locator('.mo-genie .mo-target')), /masks\/oni\/boxer\.webp/)
      assert.match(await background(host.locator('.mo-genie .mo-portrait')), /masks\/oni\/genie\.webp/)
      const portraits = host.locator('.mo-lane:not(.mo-genie) .mo-portrait')
      assert.equal(await portraits.count(), phones.length - 1)
      for (const face of await portraits.all()) assert.match(await background(face), /human\.webp/)
      const targets = host.locator('.mo-lane:not(.mo-genie) .mo-target')
      assert.equal(await targets.count(), phones.length - 1)
      for (const target of await targets.all()) assert.match(await background(target), /humanBoxer\.webp/)
      for (const phone of phones) {
        const image = await background(phone.locator('.mo-punchpad .mo-target'))
        assert.match(image, phone === phones[3] ? /masks\/oni\/boxer\.webp/ : /humanBoxer\.webp/)
      }
      await human.locator('.mo-punchpad').click()
    }
    await shot(host, 'game-' + name)
    await shot(human, 'mobile-' + name)
    if (name === 'arena') {
      for (const phone of [human, phones[1]]) {
        await phone.locator('.tt-status').filter({ hasText: 'Humans win' }).waitFor()
        assert.equal(await phone.locator('.tt-hint').textContent(), 'Time ran out')
        assert.equal(await phone.locator('.tt-sticks').isVisible(), false)
      }
      await host.locator('.thing-canvas').waitFor()
      await host.waitForFunction(() => window.arenaMusic.ended)
    }
    await host.waitForSelector('.round-palace:not([data-flight]) .stage-wish', { timeout: 23000 })
    if (name === 'chess') {
      await human.setViewportSize({ width: 375, height: 667 })
      await human.waitForSelector('.choices')
      await shot(human, 'five')
      const last = human.locator('.pick').last()
      const beforePick = await last.boundingBox()
      await last.click()
      const afterPick = await last.boundingBox()
      assert.equal(afterPick.width, beforePick.width)
      assert.equal(afterPick.height, beforePick.height)
      assert.equal(await last.getAttribute('aria-pressed'), 'true')
      const take = human.getByRole('button', { name: 'Take this wish' })
      assert.ok(await take.isEnabled())
      const ribbon = await take.boundingBox()
      assert.ok(ribbon.y + ribbon.height <= human.viewportSize().height)
      await shot(human, 'five-selected')
      await human.setViewportSize({ width: 390, height: 844 })
      // Peaches is the Genie in this round. Grant votes as a human.
      if (await last.evaluate((card) => card.classList.contains('legendary')))
        await human.locator('.pick:not(.legendary)').first().click()
      await take.click()
      await choose(genie)
      assert.match(await background(genie.locator('.locked .genie-portrait')), /\/art\/human\.webp/)
      assert.equal(await genie.locator('.locked .genie-lamp').count(), 0)
    }
    console.log('Passed · ' + name + ' and wish transition')
    await toLobby()
  }
  // A fixed wheel roll selects one-off Punching, with Pip as the Genie.
  await host.locator('.start').click()
  for (let n = 0; n < 4; n++) {
    await play()
    await human.locator('.mo-punchpad').click()
    await Promise.all(
      phones.slice(0, 3).map(async (p) => {
        await p.locator('.pick:not(.legendary)').first().click()
        await p.locator('.choices .action').click()
      }),
    )
    await host.waitForSelector('.stage-reveal')
  }
  // The session captured the roll function. Use the token-winning Pachinko
  // draw independently of the wheel, then give Three.js distinct texture IDs.
  await host.evaluate(() => {
    window.roll = 0.94
    Math.random = window.browserRandom
  })
  await host.waitForSelector('.stage-showdownReady')
  await play()
  await waitForIsland(host)
  const pip = phones[3]
  const board = pip.getByLabel('Pachinko drop board')
  await board.waitFor()
  await checkField()
  await human.getByLabel('Drag to steer').waitFor()
  assert.equal(await human.getByLabel('Pachinko drop board').count(), 0)
  const strip = pip.getByRole('button', { name: 'Drop a ball' })
  assert.equal(await human.getByRole('button', { name: 'Drop a ball' }).count(), 0)
  const drop = await strip.boundingBox()
  await strip.click({ position: { x: drop.width * 0.01, y: 12 } })
  await pip.getByText(/9 balls/).waitFor()
  await pip.reload()
  await pip.getByText(/9 balls/).waitFor()
  await pip.getByRole('button', { name: /Terrorize the Game.*1/i }).click()
  await pip.getByLabel('Choose impact point').click()
  await pip.getByText(/9 balls.*0 tokens/).waitFor()
  await shot(host, 'showdown-impact')
  await host.waitForSelector('.stage-handoff .genie-face', { timeout: 55000 })
  await human.waitForSelector('.idle .genie-face')
  await waitReady()
  assert.match(await host.locator('.scores header').textContent(), /0\/100/)
  assert.match(await pip.locator('.phone-bar').innerText(), /Human/)
  console.log('Passed · four one-offs, private board, reconnect, metal ball, role change and reset')
  await toLobby()
  fullCatalog = false
  // Exercise the optional economy on real phone views while both players
  // are waiting at Ready. The fixed random draw gives the colour game to Peaches.
  await host.evaluate(() => {
    window.roll = 0.22
    Math.random = () => window.roll
  })
  for (popup of ['dragon', 'confusingColorTap', 'betNow']) {
    const reduced = popup === 'betNow'
    await host.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await host.locator('.start').click()
    await waitReady()
    const ticket = host.locator('.statblock').filter({ hasText: 'Peaches' })
    const flag = ticket.getByRole('img', { name: 'Peaches, check your phone' })
    await flag.waitFor()
    assert.equal(await host.locator('.popup-flag').count(), 1)
    assert.equal(await flag.textContent(), '!')
    assert.equal(
      await ticket.evaluate((el) => getComputedStyle(el).animationName),
      reduced ? 'none' : 'popup-hop',
    )
    assert.equal(
      await flag.evaluate((el) => getComputedStyle(el).animationName),
      reduced ? 'none' : 'flag-pop',
    )
    await human.locator('.extra-invite').click()
    await human.waitForSelector('.extra-card')
    assert.ok(await flag.isVisible())
    await shot(human, 'bonus-' + popup)
    if (popup === 'confusingColorTap') {
      const swatches = human.locator('.extra-swatches button')
      const colors = await swatches.evaluateAll((nodes) =>
        nodes.map((el) => getComputedStyle(el, '::before').backgroundImage),
      )
      assert.equal(new Set(colors).size, 4)
      const word = await human.locator('.extra-word').textContent()
      await human.locator('.extra-swatches').getByRole('button', { name: word }).click()
    } else {
      await human.locator('.extra-action').click()
    }
    const outcome = popup === 'dragon' ? 'Dragon hired' : popup === 'betNow' ? 'Bet placed' : 'You won'
    await human.locator('.extra-notice').filter({ hasText: outcome }).waitFor()
    await flag.waitFor({ state: 'hidden' })
    await toLobby()
  }
  await host.emulateMedia({ reducedMotion: 'no-preference' })
  popup = undefined
  console.log('Passed · dragon purchase, four distinct color swatches, challenge payout and bet')
  for (const name of ['Player 5', 'Player 6', 'Twenty-four letters long', 'Player 8']) await join(name)
  // Last wheel slice, last seat as Genie.
  await host.evaluate(() => {
    window.roll = 0.94
  })
  await host.locator('.start').click()
  await play()
  await checkTemple(host, phones, shot)
  await toLobby()
  // The phones share browser storage. Make Player 8 the most recent seat
  // again after Peaches reconnected in Temple Run, ready for the rescan below.
  await phones.at(-1).reload()
  await phones.at(-1).waitForSelector('.buzz')
  await host.waitForSelector('.start:enabled')
  await host.evaluate(() => {
    window.roll = 0.67
  })
  await host.locator('.start').click()
  await play()
  await shot(host, 'eight')
  await phones.at(-1).close()
  await host.waitForSelector('.paused')
  await host.getByLabel('Connections').click()
  await host.getByRole('heading', { name: 'Scan to rejoin', exact: true }).waitFor()
  assert.equal(await host.locator('.connections .join-address').count(), 0)
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  // A closed tab has no sessionStorage. A rescan in the same browser can
  // explicitly recover the most recent local seat, even with a locked roster.
  const rescan = await tab(375, 667)
  await rescan.goto(link)
  await rescan.getByRole('button', { name: 'Rejoin as Player 8' }).click()
  await rescan.waitForSelector('.ar-pick:enabled')
  await host.waitForSelector('.paused', { state: 'hidden' })
  await rescan.close()
  await host.waitForSelector('.paused')
  await toLobby()
  await host.getByLabel('Remove Player 8').click()
  await host.getByRole('button', { name: 'Remove seat', exact: true }).click()
  await host.waitForSelector('.start:enabled')
  assert.deepEqual(errors, [])
  console.log('Passed · 8 phones, pause, lobby recovery, no browser errors')
} finally {
  await browser?.close()
  server.kill()
}
