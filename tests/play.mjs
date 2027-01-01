// Integrated browser checks against the real Rust server, HTTPS and WebRTC.
// Advance the host clock only after the preceding screen has appeared.
import { checkDrift } from './sky.mjs'
import { checkMask } from './genie.mjs'
import { chromium } from 'playwright'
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
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(([code]) => {
      throw Error('Game server exited before startup (' + code + ')')
    }),
  ])
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] })
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
  if (localOnly)
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'RTCPeerConnection', { value: undefined })
    })
  await ctx.addInitScript(() => {
    if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = async () => 'granted'
  })
  ctx.setDefaultTimeout(14000)
  const defaults = JSON.parse(
    await readFile(new URL('../spec/big-orange-heads-options.json', import.meta.url), 'utf8'),
  )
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
    await p.screenshot({ path: 'test-results/' + name + '.jpg', quality: 85, animations: 'disabled' })
  }
  const host = await tab(1280, 720)
  let trackRequests = 0
  host.on('request', (r) => {
    if (r.url().endsWith('/race/course.bin')) trackRequests++
  })
  await ctx.clock.install()
  await host.addInitScript(() => {
    Math.random = () => window.paces?.shift() ?? window.roll ?? 0.67
  })
  await host.route('**/big-orange-heads-options.json', async (route) => {
    const config = structuredClone(defaults)
    config.minigames.horseRace.trackUnits = 6
    // Leave time for the phone to disconnect even on a slow shared renderer.
    config.minigames.horseRace.strideMs = 2200
    await route.fulfill({ json: config })
  })
  await host.goto(url)
  assert.equal(await host.locator('.game-version').textContent(), process.env.VITE_GAME_VERSION || 'v0.0.0')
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
  await checkDrift(palace.locator('.sky-print'))
  const qr = host.locator('.qr img')
  await qr.waitFor()
  await host.evaluate(() => document.fonts.ready.then(() => true))
  assert.equal(await host.locator('.topline .lucide-wifi, .invitation p').count(), 0)
  const copy = host.locator('.qr + .copy')
  assert.equal(await copy.innerText(), 'Copy invite link')
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url })
  await copy.click()
  await host.getByRole('button', { name: 'Copied', exact: true }).waitFor()
  const copiedLink = await host.evaluate(() => navigator.clipboard.readText())
  const wings = host.locator('.butterfly, .orbit-butterfly')
  assert.equal(await wings.count(), 5)
  assert.ok(
    await wings.evaluateAll((items) =>
      items.every((item) =>
        ['::before', '::after'].every((side) => {
          const style = getComputedStyle(item, side)
          return style.animationName === 'wingbeats' && style.animationDuration === '2.7s'
        }),
      ),
    ),
  )
  assert.notEqual(await qr.evaluate((img) => getComputedStyle(img).clipPath), 'none')
  assert.equal(await jumbotron.count(), 0)
  await checkMask(host.locator('.hero .genie-face'))
  const music = host.locator('audio[src$="baiana.webm"]')
  const playing = () =>
    host.waitForFunction(() => {
      const track = document.querySelector('audio')
      return track && !track.paused && track.currentTime > 0
    })
  await host.locator('.room-mark').click()
  await playing()
  await host.getByRole('button', { name: 'Mute lobby music', exact: true }).click()
  assert.ok(await music.evaluate((track) => track.paused))
  await host.getByRole('button', { name: 'Unmute lobby music' }).click()
  await playing()
  await shot(host, 'lobby')
  const fullscreen = host.getByRole('button', { name: 'Fullscreen', exact: true })
  await fullscreen.click()
  await host.getByRole('button', { name: 'Exit fullscreen' }).click()
  await fullscreen.waitFor()
  await host.getByRole('button', { name: 'Play demo' }).waitFor()
  // Readers should announce each cutout headline once as complete words.
  await host.getByRole('heading', { name: 'Big Orange Heads', exact: true }).waitFor()
  await host.getByRole('heading', { name: 'Scan to join', exact: true }).waitFor()
  assert.equal(await host.locator('.masthead .cut-letter').count(), 14)
  assert.equal(await host.locator('img[src^="/art/"]').count(), 0)
  assert.equal(await host.getByRole('button', { name: 'How to play' }).count(), 0)
  await host.getByLabel('Connections').click()
  const link = await host.locator('.join-link').innerText()
  assert.equal(copiedLink, link)
  await host.getByRole('button', { name: 'Close', exact: true }).click()
  assert.ok(!(await host.locator('.hero .invitation').innerText()).includes(link))
  // Load in parallel, then join in order so the seeded draw selects Grant.
  const phones = await Promise.all(
    ['Peaches', 'Olive', 'Grant'].map(async (name) => {
      const phone = await tab(390, 844)
      await phone.goto(link)
      await phone.locator('#name').fill(name)
      return phone
    }),
  )
  const [human, olive, genie] = phones
  async function join(phone) {
    await phone.locator('form button:not(.secondary)').click()
    await phone.locator('.buzz').waitFor()
  }
  const status = host.locator('.players [role="status"]')
  assert.equal(await host.locator('.seats h2 + .seat-requirement').innerText(), '3 players required')
  assert.equal(await status.innerText(), '')
  await join(human)
  const lobbyLayers = () =>
    host.evaluate(() => ({
      paper: Array.from(
        document.querySelectorAll('.hero :is(.invitation, .seats)'),
        (el) => getComputedStyle(el, '::before').translate,
      ),
      contents: Array.from(
        document.querySelectorAll('.hero :is(h2, .qr img, .copy, .seated b, .seated button)'),
        (el) => el.getBoundingClientRect().toJSON(),
      ),
    }))
  await host.mouse.move(40, 160)
  const left = await lobbyLayers()
  await host.mouse.move(1240, 600)
  const right = await lobbyLayers()
  assert.equal(left.paper.length, 2)
  assert.ok(
    left.paper.every((offset, i) => offset !== right.paper[i]),
    'Both lobby papers should move',
  )
  assert.deepEqual(right.contents, left.contents, 'Lobby text, QR and controls should stay fixed')
  await host.emulateMedia({ reducedMotion: 'reduce' })
  assert.deepEqual((await lobbyLayers()).paper, ['none', 'none'])
  await host.emulateMedia({ reducedMotion: 'no-preference' })
  for (const selector of ['.seat-count', '.seat-requirement', '.seat-no', '.seated b'])
    assert.match(
      await host
        .locator(selector)
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily),
      /Orange Hand/,
    )
  assert.equal(await status.innerText(), '2 more players needed')
  assert.equal(await human.locator('audio').count(), 0)
  await join(olive)
  const startLabelOpacity = () =>
    host.locator('.start > span').evaluate((label) => Number(getComputedStyle(label).opacity))
  assert(await host.locator('.start').isDisabled())
  assert((await startLabelOpacity()) < 1, 'Mute the cutout letters while the lobby waits for players')
  assert.equal(await status.innerText(), '1 more player needed')
  await join(genie)
  await status.filter({ hasText: 'Waiting for 3 players to choose a Genie mask' }).waitFor()
  assert.equal(await host.locator('.start').isDisabled(), true)
  assert.equal(await human.getByRole('button', { name: 'Start game' }).isDisabled(), true)
  assert.equal(await human.locator('.mask-picker [aria-pressed="true"]').count(), 0)
  await human.getByRole('button', { name: 'Stephane', exact: true }).click()
  await olive.getByRole('button', { name: 'Tiki', exact: true }).click()
  await status.filter({ hasText: 'Waiting for 1 player to choose a Genie mask' }).waitFor()
  assert(await host.locator('.start').isDisabled())
  const phoneStart = human.getByRole('button', { name: 'Start game' })
  assert(await phoneStart.isDisabled())
  await genie.getByRole('button', { name: 'Drama', exact: true }).click()
  await host.waitForSelector('.start:enabled')
  await phoneStart.and(human.locator(':enabled')).waitFor()
  assert.equal(await status.innerText(), '')
  assert.equal(await startLabelOpacity(), 1)
  assert.equal(await genie.getByRole('button', { name: 'Start game' }).count(), 0)
  await genie.locator('.mask-picker').waitFor()
  assert.equal(await genie.locator('.mask-picker button').count(), 8)
  await genie.getByRole('button', { name: 'Drama', pressed: true }).waitFor()
  await human.locator('.mask-picker button[aria-label="Drama"]:disabled').waitFor()
  await host.locator('.hero .genie-face[data-mask="bejeweled"]').waitFor()
  await Promise.all([
    checkMask(genie.locator('.buzz .genie-face[data-mask="drama"]')),
    checkMask(human.locator('.buzz .genie-face[data-mask="bejeweled"]')),
  ])
  const lobbyTrack = await music.elementHandle()
  const lobbyTime = await lobbyTrack.evaluate((track) => {
    window.musicEvents = []
    for (const event of ['pause', 'seeking'])
      track.addEventListener(event, () => window.musicEvents.push(event))
    return track.currentTime
  })
  assert.ok(lobbyTime > 0)
  assert.match(await lobbyTrack.getAttribute('src'), /music\/baiana\.webm$/)
  await host.locator('.start').click()
  const waitReady = () => Promise.all(phones.map((p) => p.waitForSelector('.ready-cta:enabled')))
  async function checkField() {
    assert.equal(await host.locator('.scores, .statblock, .cloud-palace').count(), 0)
    const sky = phones[0].locator('.phone:is([data-phase="playing"], [data-phase="showdown"]) .meteors')
    assert.equal(await sky.evaluate((el) => getComputedStyle(el, '::after').animationPlayState), 'paused')
    assert.deepEqual(await host.locator('.game-screen').boundingBox(), { x: 0, y: 0, ...host.viewportSize() })
  }
  const play = async () => {
    await waitReady()
    await checkScoreboard()
    assert.equal(await host.locator('.copper-moon').count(), 0)
    const example = host.locator('.stage-ready .preview-screen .ar-broadcast')
    await example.waitFor()
    assert.equal(await host.locator('.preview :is(.preview-label, .sticker)').count(), 0)
    const butterflies = host.locator('.match .butterfly:visible')
    assert.equal(await butterflies.count(), 2)
    assert.ok(
      await butterflies.evaluateAll((items) =>
        items.every((item) => getComputedStyle(item, '::before').animationDuration === '1.35s'),
      ),
    )
    const opening = await example.elementHandle()
    assert.equal(await opening.evaluate((canvas) => canvas.width), 512)
    const paintedTrack = () =>
      host.waitForFunction(
        () =>
          document.querySelector('.ar-broadcast')?.getContext('2d').getImageData(240, 80, 1, 1).data[3] ===
          255,
      )
    await paintedTrack()
    await ctx.clock.fastForward(7000)
    await example.waitFor()
    assert.equal(await opening.evaluate((node) => node.isConnected), false)
    await paintedTrack()
    assert.equal(trackRequests, 1)
    assert.equal(await example.count(), 1)
    await host.emulateMedia({ reducedMotion: 'reduce' })
    await host.locator('.stage-ready .playbill.still .sticker').waitFor()
    assert.equal(await host.locator('.preview-screen').count(), 0)
    await host.emulateMedia({ reducedMotion: 'no-preference' })
    await example.waitFor()
    assert.equal(await host.locator('.game-screen > *').count(), 0)
    for (const phone of phones) {
      assert.equal(await phone.locator('.preview-screen').count(), 0)
      assert.ok(await phone.locator('.ready-cta').isEnabled())
      const art = phone.locator('.ready-moon')
      assert.equal(await art.evaluate((el) => getComputedStyle(el).backgroundImage), 'none')
      const prop = art.locator('.sticker-horseRace .prop')
      const { horse, rider } = await prop.evaluate((el) => ({
        horse: getComputedStyle(el, '::before').backgroundImage,
        rider: getComputedStyle(el, '::after').backgroundImage,
      }))
      assert.match(horse, /race\/genie\.webp/)
      assert.match(rider, /masks\/drama\/genieHorse\.webp/)
      assert.ok(await prop.locator('.hat').isVisible())
    }
    await shot(host, 'ready-demo')
    await Promise.all(phones.map((p) => p.locator('.ready-cta').click()))
    await host.locator('[data-flight="enter"]').waitFor()
    await ctx.clock.fastForward(1900)
    await host.waitForSelector('.match:not(:has([data-flight], .round-panel)) > .game-screen:not([hidden])')
    assert.equal(await host.locator('.preview-screen').count(), 0)
    for (const phone of phones) {
      await phone.locator('.phone[data-phase="playing"]').waitFor()
      assert.equal(await phone.locator('.ready-moon').count(), 0)
    }
    await checkField()
  }
  const choose = async (p) => {
    await p.locator('.pick').first().click()
    await p.locator('.choices .action').click()
  }
  async function chooseRace(leader) {
    await leader.locator('.pick').filter({ hasText: 'Playing the Ponies' }).click()
    await leader.locator('.choices .action').click()
    await leader.locator('.pick').filter({ hasText: 'Classic' }).click()
    await leader.locator('.choices .action').click()
  }
  // The fixed 0.67 roll draws Temple Run, then breaks the three-way tie for Grant.
  await waitReady()
  await host.locator('.stage-showdownReady').waitFor()
  assert.equal(await host.locator('.statblock .scrap-genie').count(), 0)
  assert.ok(await lobbyTrack.evaluate((track) => track.paused))
  for (const p of phones) {
    await p.getByText('Win to become Genie').waitFor()
    assert.equal(await p.locator('.pick').count(), 0)
  }
  await shot(host, 'first-showdown')
  await Promise.all(phones.map((p) => p.locator('.ready-cta').click()))
  await host.locator('[data-flight="enter"]').waitFor()
  await ctx.clock.fastForward(1900)
  await host.locator('.cue-countdown').waitFor()
  await ctx.clock.fastForward(5100)
  await host.locator('.cue-countdown').waitFor({ state: 'detached' })
  assert.equal(await host.locator('.game-screen .temple-seat').count(), 3)
  for (const p of phones) await p.locator('.temple-pad').waitFor()
  await ctx.clock.fastForward(190000)
  await host.locator('.cue-result').waitFor()
  await ctx.clock.fastForward(5200)
  await host.locator('[data-flight="return"]').waitFor()
  await ctx.clock.fastForward(1900)
  await host.locator('.round-palace:not([data-flight]) .stage-handoff').waitFor()
  await ctx.clock.fastForward(3700)
  await host.locator('.stage-game').waitFor()
  assert.equal(await jumbotron.locator('.heart-on').count(), 2)
  assert.equal(await host.locator('.statblock:has(.scrap-genie) .who b').innerText(), 'Grant')
  assert.deepEqual(await host.evaluate(() => window.musicEvents), ['pause'])
  await host.evaluate(() => {
    window.musicEvents = []
  })
  await chooseRace(genie)
  const background = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundImage)
  const peaches = await background(
    host.locator('.statblock').filter({ hasText: 'Peaches' }).locator('.scrap-human'),
  )
  assert.match(peaches, /human\.webp/)
  await play()
  assert.ok(
    await lobbyTrack.evaluate(
      (track, time) => track.isConnected && !track.paused && track.currentTime > time,
      lobbyTime,
    ),
  )
  assert.deepEqual(await host.evaluate(() => window.musicEvents), [])
  await lobbyTrack.dispose()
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
  assert.equal(await host.locator('.ar-bets').count(), 0)
  assert.equal(await host.locator('.ar-card').count(), 4)
  const riderMask = /masks\/drama\/genieHorse\.webp/
  const rider = (steed) => steed.evaluate((el) => getComputedStyle(el, '::before').backgroundImage)
  assert.match(await rider(host.locator('.ar-genie-horse')), riderMask)
  assert.equal(await host.locator('.ar-card .ar-genie-horse').count(), 1)
  await race.evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const draw = ctx.drawImage
    ctx.drawImage = function (sprite, ...args) {
      if (sprite.src?.endsWith('/genieHorse.webp')) canvas.dataset.rider = sprite.src
      draw.call(this, sprite, ...args)
    }
  })
  await genie.getByRole('button', { name: 'Predict last #1 Sakura Dash' }).waitFor()
  assert.equal(await genie.locator('.ar-pick').count(), 3)
  assert.equal(await human.locator('.ar-pick').count(), 3)
  assert.equal(await human.getByRole('button', { name: /Epona/ }).count(), 0)
  await shot(host, 'horse-paddock')
  assert.match(await background(genie.locator('.phone-bar .scrap-genie')), /masks\/drama\/genie\.webp/)
  assert.equal(await background(human.locator('.phone-bar .scrap-human')), peaches)
  await pickHorses()
  const bets = host.locator('.ar-bet')
  await bets.first().waitFor()
  assert.deepEqual(await bets.nth(0).locator('.ar-backers span').allTextContents(), ['Peaches', 'Olive'])
  assert.equal(await bets.nth(0).locator('.ar-prediction').innerText(), 'Genie predicts last')
  assert.equal(await bets.nth(1).locator('.ar-backers').innerText(), 'Grant')
  assert.equal(await bets.locator('.ar-prediction').count(), 1)
  await genie.locator('.ar-book').getByText('Epona').waitFor()
  assert.match(await background(genie.locator('.ar-steed')), /race\/genie\.webp/)
  assert.match(await rider(genie.locator('.ar-steed')), riderMask)
  assert.equal(await rider(human.locator('.ar-steed')), 'none')
  await ctx.clock.fastForward(2200)
  await human.waitForSelector('.ar-tag:text("1 / 6")')
  assert.equal((await race.getAttribute('aria-label')).split('/6').length - 1, 4)
  await host.locator('.ar-broadcast[data-rider]').waitFor()
  assert.match(await race.getAttribute('data-rider'), riderMask)
  await host.waitForFunction(() => {
    const screen = document.querySelector('.ar-broadcast')
    return screen?.getContext('2d').getImageData(480, 160, 1, 1).data[3] === 255
  })
  const racePhone = human.url()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await human.goto(racePhone)
  await host.locator('.paused').waitFor({ state: 'hidden' })
  await human.locator('.ar-book').getByText('Sakura Dash').waitFor()
  assert.equal(await human.locator('.ar-pick').count(), 0)
  assert.ok((await human.locator('.ar-meter').evaluate((el) => el.value)) >= 1)
  const resultBoard = host.locator('.ar-result-board')
  // Give the Genie a legendary wish even when the pool has more than five cards.
  await host.evaluate(() => (window.roll = 0.99))
  await ctx.clock.fastForward(14000)
  await resultBoard.waitFor()
  assert.equal(await host.locator('.ar-bets').count(), 0)
  assert.match(await resultBoard.getAttribute('aria-label'), /^Sakura Dash won in .*s\. #1 Sakura Dash 6\/6/)
  const returning = host.locator('.round-palace[data-flight="return"]')
  const loss = returning.locator('.heart-lost')
  await ctx.clock.fastForward(5200)
  await host.locator('.heart-loss').waitFor()
  assert.equal(await human.locator('.heart-loss').count(), 0)
  await ctx.clock.fastForward(4000)
  // Everyone backed the winning horse and cleared all fences. Keep the opening IQ on screen.
  const totals = host.locator('.iq-recap[data-stage="opening"]')
  await totals.waitFor()
  assert.deepEqual(
    await totals.locator('.iq-digits title').allTextContents(),
    Array(phones.length - 1).fill('100'),
  )
  assert.equal(await totals.locator('footer svg[fill="currentColor"]').count(), 1)
  await shot(host, 'unchanged-iq')
  assert.equal(await human.locator('.iq-recap').count(), 0)
  await ctx.clock.fastForward(4500)
  await loss.waitFor()
  assert.equal(await loss.evaluate((el) => getComputedStyle(el).opacity), '1')
  await ctx.clock.fastForward(1900)
  await host.waitForSelector('.round-palace:not([data-flight]) .stage-wish')
  const wishes = host.locator('audio[src$="sacred-springs.webm"]')
  await host.waitForFunction(() => {
    const track = document.querySelector('audio[src$="sacred-springs.webm"]')
    return track && !track.paused && track.currentTime > 0
  })
  assert.ok(await music.evaluate((track) => track.paused))
  assert.equal(await jumbotron.locator('.heart-on').count(), 1)
  assert.equal(await host.locator('.statblock:has(.scrap-genie) .stats').innerText(), 'Genie')
  async function toLobby() {
    await host.getByRole('button', { name: 'Lobby', exact: true }).click()
    await host.locator('dialog .action').click()
    await host.waitForSelector('.start')
  }
  assert.equal(await human.locator('.pick').count(), 3)
  assert.equal(await genie.locator('.pick').count(), 5)
  await shot(genie, 'losing-wishes')
  await genie.locator('.pick.legendary').click()
  const chosen = await genie.locator('.pick[aria-pressed=true] b').textContent()
  await genie.reload()
  await genie.locator('.pick[aria-pressed=true]').waitFor()
  assert.equal(await genie.locator('.pick[aria-pressed=true] b').textContent(), chosen)
  await genie.locator('.choices .action').click()
  await Promise.all(phones.filter((p) => p !== genie).map((p) => choose(p)))
  await Promise.all(
    [host, ...phones].map((page) =>
      checkMask(
        page.locator(
          ':is(.stage-reveal, .phone[data-phase="reveal"]) .genie-face[data-mask="drama"][data-mood="tragedy"]',
        ),
      ),
    ),
  )
  await host.locator('.grant[data-rarity="legendary"]').filter({ hasText: chosen }).first().waitFor()
  assert.ok(await wishes.evaluate((track) => track.paused))
  await shot(host, 'granted-wishes')
  await ctx.clock.fastForward(3600)
  await waitReady()
  const preview = host.locator('.stage-ready .announcement')
  assert.equal(await preview.locator('.perk').innerText(), 'Race the full distance.')
  assert.equal(await preview.locator('p, strong, .advantage').count(), 0)
  await toLobby()
  assert.deepEqual(errors, [])
  console.log('Passed · 3 phones, pause, lobby recovery, no browser errors')
} finally {
  await browser?.close()
  server.kill()
}
