// Integrated browser checks against the real Rust server, HTTPS and WebRTC.
// The only test overrides are the host's RNG and its fetched playtest settings.
import { checkDemo } from './demo.mjs'
import { checkDrift } from './sky.mjs'
import { checkMask, checkMaskMotion } from './genie.mjs'
import { chromium } from 'playwright'
import { checkPenguins } from './penguins.mjs'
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
    config.minigames.horseRace.trackUnits = 6
    // Leave time for the phone to disconnect even on a slow shared renderer.
    config.minigames.horseRace.strideMs = 2200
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
  await checkDrift(palace.locator('.sky-print'))
  const qr = host.locator('.qr img')
  await qr.waitFor()
  await host.evaluate(() => document.fonts.ready.then(() => true))
  assert.equal(await host.locator('.topline .lucide-wifi, .invitation p, .invitation .copy').count(), 0)
  assert.notEqual(await qr.evaluate((img) => getComputedStyle(img).clipPath), 'none')
  const atRest = await qr.boundingBox()
  const moon = palace.locator('.copper-moon')
  const before = await moon.boundingBox()
  const title = host.locator('.masthead')
  const centered = await title.boundingBox()
  await host.mouse.move(20, 360)
  await host.locator('.backdrop-camera .layers, .masthead').evaluateAll(async (layers) => {
    await Promise.all(layers.flatMap((layer) => layer.getAnimations().map((motion) => motion.finished)))
  })
  assert.ok((await moon.boundingBox()).x > before.x)
  assert.ok((await title.boundingBox()).x < centered.x)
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
  assert.equal(await host.getByRole('button', { name: 'How to play' }).count(), 0)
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
  await human.getByRole('button', { name: 'Start game' }).waitFor()
  await genie.locator('.mask-picker').waitFor()
  assert.equal(await genie.locator('.mask-picker button').count(), 8)
  const glow = (canvas) => canvas.evaluate((node) => getComputedStyle(node).color)
  const trails = host.locator('.genie-trails')
  const opal = await glow(trails)
  await genie.getByRole('button', { name: 'Cat', exact: true }).click()
  await checkMask(genie.locator('.buzz .genie-face[data-mask="cat"]'))
  await checkMask(human.locator('.buzz .genie-face[data-mask="bejeweled"]'))
  await checkMask(host.locator('.hero .genie-face[data-mask="bejeweled"]'))
  await genie.getByRole('button', { name: 'Drama', exact: true }).click()
  await genie.getByRole('button', { name: 'Drama', pressed: true }).waitFor()
  await human.locator('.mask-picker button[aria-label="Drama"]:disabled').waitFor()
  await host.locator('.hero .genie-face[data-mask="bejeweled"]').waitFor()
  assert.equal(await glow(trails), opal)
  await checkMask(genie.locator('.buzz .genie-face[data-mask="drama"]'))
  await genie.reload()
  await genie.getByRole('button', { name: 'Drama', exact: true, pressed: true }).waitFor()
  await checkMask(genie.locator('.buzz .genie-face[data-mask="drama"]'))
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

  assert.equal(await startLabelOpacity(), 1)
  const lobbyTrack = await music.elementHandle()
  await host.locator('.start').click()
  await music.waitFor({ state: 'detached' })
  assert.ok(await lobbyTrack.evaluate((track) => track.paused))
  await lobbyTrack.dispose()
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
  async function chooseRace(leader) {
    await leader.locator('.pick').filter({ hasText: 'Playing the Ponies' }).click()
    await leader.locator('.choices .action').click()
    await leader.locator('.pick').filter({ hasText: 'Classic' }).click()
    await leader.locator('.choices .action').click()
  }
  await host.locator('.stage-game').waitFor()
  await checkDrift(palace.locator('.sky-print'))
  await chooseRace(genie)
  const background = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundImage)
  const peaches = await background(
    host.locator('.statblock').filter({ hasText: 'Peaches' }).locator('.scrap-human'),
  )
  assert.match(peaches, /human-coaster\.webp/)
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
  await genie.getByRole('button', { name: 'Predict last #1 Sakura Dash' }).waitFor()
  assert.equal(await genie.locator('.ar-pick').count(), 3)
  assert.equal(await human.locator('.ar-pick').count(), 3)
  assert.equal(await human.getByRole('button', { name: /Ganonhorse/ }).count(), 0)
  await shot(host, 'horse-paddock')
  await shot(genie, 'genie-horse')
  assert.match(await background(genie.locator('.phone-bar .scrap-genie')), /masks\/drama\/genie\.webp/)
  assert.equal(await background(human.locator('.phone-bar .scrap-human')), peaches)
  assert.match(await background(genie.locator('.ar-steed').first()), /race\/runners\.png/)
  assert.match(await background(human.locator('.ar-steed').first()), /race\/runners\.png/)
  await shot(human, 'mobile-horse')
  await human.setViewportSize({ width: 568, height: 320 })
  await shot(human, 'short-horse')
  await human.setViewportSize({ width: 390, height: 844 })
  await pickHorses()
  await genie.locator('.ar-book').getByText('Ganonhorse').waitFor()
  assert.match(await background(genie.locator('.ar-steed')), /race\/ganondorf\.webp/)
  await human.waitForSelector('.ar-tag:text("1 / 6")')
  assert.equal((await race.getAttribute('aria-label')).split('/6').length - 1, 4)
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
  await resultBoard.waitFor()
  assert.match(await resultBoard.getAttribute('aria-label'), /^Sakura Dash won in .*s\. #1 Sakura Dash 6\/6/)
  await shot(host, 'horse-results')
  // Everyone backed the winning horse and cleared all fences. Skip straight to the settled scores.
  const totals = host.locator('.iq-recap[data-stage="total"]')
  await totals.waitFor()
  assert.deepEqual(
    await totals.locator('.iq-ticket b').allTextContents(),
    Array(phones.length - 1).fill('±0 IQ'),
  )
  assert.equal(await totals.locator('footer svg[fill="currentColor"]').count(), 2)
  await shot(host, 'unchanged-iq')
  const returning = host.locator('.round-palace[data-flight="return"]')
  const loss = returning.locator('.heart-lost')
  await loss.waitFor()
  assert.equal(await loss.evaluate((el) => getComputedStyle(el).opacity), '1')
  await host.waitForSelector('.round-palace:not([data-flight]) .stage-wish')
  assert.equal(await jumbotron.locator('.heart-on').count(), 2)
  assert.equal(await host.locator('.statblock.genie .stats svg[fill="currentColor"]').count(), 2)
  const effects = jumbotron.locator('.heart-lost, .forum-flash')
  assert.deepEqual(
    await effects.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).animationName)),
    ['heart-pop', 'forum-flash'],
  )
  await effects.evaluateAll((nodes) =>
    Promise.all(nodes.flatMap((node) => node.getAnimations().map((animation) => animation.finished))),
  )
  assert.equal(await jumbotron.locator('.heart-lost').evaluate((el) => getComputedStyle(el).opacity), '0')
  async function toLobby() {
    await host.getByRole('button', { name: 'Lobby', exact: true }).click()
    await host.locator('dialog .action').click()
    await host.waitForSelector('.start')
  }
  assert.equal(await human.locator('.pick').count(), 3)
  assert.equal(await genie.locator('.pick').count(), 5)
  await shot(host, 'round-wishes')
  await shot(genie, 'losing-wishes')
  await genie.locator('.pick').nth(2).click()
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
  await shot(host, 'wishes-granted')
  await waitReady()
  await host.locator('.stage-ready .perk').filter({ hasText: 'Classic' }).waitFor()
  await shot(host, 'round-two')
  await toLobby()
  await host.locator('.start:enabled').click()
  for (const name of ['Penguin’s Arena', 'Classic']) {
    await genie.locator('.pick').filter({ hasText: name }).click()
    await genie.locator('.choices .action').click()
  }
  // A beep on the closing fist would repeat the same image four times.
  await host.evaluate(() => {
    const start = OscillatorNode.prototype.start
    const poses = new Set()
    const tones = []
    OscillatorNode.prototype.start = function (...args) {
      start.apply(this, args)
      const hand = document.querySelector('.round-count')
      if (!hand) return
      poses.add(hand.toDataURL())
      tones.push(this.frequency.value)
    }
    window.countdownCues = () => {
      OscillatorNode.prototype.start = start
      return { poses: poses.size, tones }
    }
  })
  await play()
  assert.deepEqual(await host.evaluate(() => window.countdownCues()), {
    poses: 5,
    tones: [660, 660, 660, 660, 1040],
  })
  await checkPenguins(host, [human, genie], shot)
  await toLobby()
  for (const name of ['Player 5', 'Player 6', 'Twenty-four letters long', 'Player 8']) await join(name)
  await host.evaluate(() => (window.roll = 0.99))
  await host.locator('.start').click()
  const queen = phones.at(-1)
  for (const name of ['Killer Geen Black', 'Pinball']) {
    await queen.locator('.pick').filter({ hasText: name }).click()
    await queen.locator('.choices .action').click()
  }
  await play()
  await host.locator('.geen-field').waitFor()
  await Promise.all(
    phones.map(async (phone) => {
      await phone.locator('.geen-monitor').waitFor()
      assert.equal(await phone.locator('.geen-score').textContent(), '0 / 20')
    }),
  )
  await queen.locator('.geen-dash').click()
  for (const worker of phones.slice(0, -1)) await worker.locator('.geen-jump').waitFor()
  await human.keyboard.down('ArrowRight')
  await human.locator('.geen-jump').click()
  await human.goto('about:blank')
  await host.locator('.paused').waitFor()
  await human.goto(racePhone)
  await human.locator('.geen-throw').waitFor()
  await host.locator('.paused').waitFor({ state: 'hidden' })
  assert.equal(await human.locator('.geen-dash').count(), 0)
  // Rejoin the Queen too. This is also the last local seat for the later rescan.
  await queen.reload()
  await queen.locator('.geen-dash').waitFor()
  await host.locator('.paused').waitFor({ state: 'hidden' })
  assert.equal(await queen.locator('.geen-throw').count(), 0)
  await shot(host, 'geen-eight')
  await host.mouse.move(100, 4)
  await toLobby()
  await host.locator('.start').click()
  await chooseRace(phones.at(-1))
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
