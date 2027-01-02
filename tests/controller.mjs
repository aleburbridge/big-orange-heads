// Exercise the built controller with deterministic host packets, including combinations
// that are hard to arrange in a live room. tests/play.mjs covers real multiplayer.
import { strict as assert } from 'node:assert'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { checkPenguinSticks } from './penguins.mjs'
import { checkTempleLanes } from './temple.mjs'
import { watchMusic } from './music.mjs'
import { checkDemo } from './demo.mjs'
import { checkGeen } from './geen-controller.mjs'
import { checkDrift } from './sky.mjs'
import { checkMask, checkTrails } from './genie.mjs'

const options = JSON.parse(await readFile('spec/big-orange-heads-options.json', 'utf8'))
const sizes = [
  [320, 568],
  [568, 320],
]
const player = {
  id: 'pip',
  name: 'Pip',
  iq: 100,
  genieousness: 10,
  hasOrangeHead: false,
  wishIds: [],
}
const state = {
  type: 'state',
  session: 'test',
  phase: 'playing',
  game: 'horseRace',
  roundId: 'horse',
  number: 1,
  genie: 'pip',
  genieName: 'Pip',
  genieTotal: 10,
  hearts: 2,
  twist: { id: 'classic', name: 'Classic', text: 'Race the full distance.' },
  now: 0,
  roundStart: 0,
  until: 0,
  ready: true,
  paused: false,
  player,
  wishes: [],
}
async function takeClicks(page, count = 0) {
  if (count) await page.waitForFunction((n) => window.buttonSounds.length >= n, count)
  return page.evaluate(() => window.buttonSounds.splice(0).join())
}

async function connect(page, origin, join) {
  let socket
  const inputs = []
  await watchMusic(page)
  await page.addInitScript(() => {
    window.RTCPeerConnection = undefined
    if (window.DeviceOrientationEvent) window.DeviceOrientationEvent.requestPermission = async () => 'granted'
  })
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws
    ws.onMessage((raw) => {
      const { op, data } = JSON.parse(raw)
      if (op === 'join')
        ws.send(JSON.stringify({ op: 'seat', id: player.id, name: player.name, token: 'a'.repeat(32) }))
      if (data?.local === 'ready') {
        ws.send(JSON.stringify({ op: 'signal', data: { local: 'ready' } }))
        send({ type: 'lobby', index: 0, count: 4 })
      }
      if (data?.packet?.[0] === 'message') inputs.push(data.packet[1])
    })
  })
  function send(message) {
    socket.send(
      JSON.stringify({ op: 'signal', data: { local: 'packet', packet: ['message', message, 'reliable'] } }),
    )
  }
  await page.goto(new URL('/join/TEST', origin).href)
  await page.locator('#name').waitFor()
  await join(page)
  await page.locator('.buzz').waitFor()
  send({ type: 'init', session: state.session, options })
  return { send, inputs }
}

async function joinPhone(page) {
  await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }))
  await page.locator('#name').fill(player.name)
  await page.locator('form button:not(.secondary)').tap()
}

async function checkLobby(page) {
  const scripts = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname),
  )
  assert.ok(!scripts.some((path) => /\/(Host|Arena|Demo|ReadyPreview)-.*\.js$/.test(path)))
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    // The small join portrait and lamp should not allocate a stage-sized bitmap.
    for (const part of ['.genie-lamp', '.genie-face']) {
      const canvas = page.locator(part)
      await checkMask(canvas)
      assert.ok(await canvas.evaluate((el) => el.width <= 256))
    }
    const join = await page.locator('form button:not(.secondary)').boundingBox()
    assert.ok(join.x >= 0 && join.x + join.width <= width && join.y + join.height <= height)
  }
  await page.locator('#name').fill(player.name)
  // Joining still needs native selection and paste.
  assert.ok(
    await page.locator('#name').evaluate((input) => {
      input.select()
      return (
        input.selectionEnd === input.value.length &&
        input.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
      )
    }),
  )
  const join = page.locator('form button:not(.secondary)')
  await join.hover()
  await join.locator('svg').hover()
  assert.equal(await takeClicks(page), '')
  await join.tap()
  assert.equal(await takeClicks(page, 1), 'tarot-1')
  const masks = page.locator('.mask-picker button')
  await masks.first().waitFor()
  assert.equal(await masks.count(), 8)
  for (const [i, button] of (await masks.all()).entries()) {
    await button.tap()
    assert.equal(await takeClicks(page, 1), 'mask-select-' + (i + 1))
  }
  const wave = page.locator('.buzz')
  await wave.tap()
  const exit = page.getByRole('button', { name: 'Exit fullscreen' })
  await exit.waitFor()
  assert.ok(await page.evaluate(() => document.fullscreenElement === document.documentElement))
  await exit.tap()
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).waitFor()
  await wave.tap()
  assert.equal(await takeClicks(page, 3), 'tarot-2,tarot-3,tarot-1')
  // Orientation still tilts the lobby independently of the game inputs.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // Media query listeners can run a frame after the preference changes.
  await page.waitForFunction(() => {
    for (const gamma of [0, 18])
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 20, gamma }))
    return !!parseFloat(document.querySelector('.phone').style.getPropertyValue('--roll'))
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await checkOrrery(page)
}

async function checkOrrery(page) {
  const sky = page.locator('.orrery')
  const pose = () => sky.locator('.layers').evaluate((el) => getComputedStyle(el).transform)
  const button = page.locator('.buzz')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    assert.deepEqual(await sky.boundingBox(), { x: 0, y: 0, width, height })
    assert.ok(await sky.locator('.planets').isVisible())
    if (height > width) {
      const center = await sky
        .locator('.planets')
        .evaluate((el) => parseFloat(getComputedStyle(el, '::before').top))
      assert.ok(center > height * 0.65 && center < height * 0.88)
      const rings = await sky.locator('.orbits').evaluate((el) => getComputedStyle(el, '::after').maskImage)
      assert.notEqual(rings, 'none')
    }
    if (width === 320) await page.screenshot({ path: 'test-results/orrery-' + width + '.png' })
  }
  const still = await pose()
  const hit = await button.boundingBox()
  await page.mouse.move(10, 20)
  assert.equal(await pose(), still)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  await checkDrift(sky.locator('.meteors'))
  await page.mouse.move(540, 50, { steps: 6 })
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.orrery .layers')).transform.startsWith('matrix3d'),
  )
  assert.deepEqual(await button.boundingBox(), hit)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(
    (rest) => getComputedStyle(document.querySelector('.orrery .layers')).transform === rest,
    still,
  )
  assert.equal(
    await sky.locator('.meteors').evaluate((el) => getComputedStyle(el, '::after').animationName),
    'none',
  )
}

async function checkHeart(page, { send, inputs }) {
  for (const genie of [true, false]) {
    const roundId = genie ? 'heart-genie' : 'heart-human'
    send({ ...state, game: 'heartAttack', roundId, genie: genie ? 'pip' : 'grant' })
    const first = {
      genie,
      tick: 1,
      iq: 90,
      epoch: 4,
      hp: 100,
      energy: 100,
      ammo: 30,
      goo: genie,
      modes: genie ? ['sweep', 'prism', 'clap', 'feint', 'shotgun', 'delayed', 'mirror', 'claw'] : undefined,
      slamCost: 20,
      blastCost: 50,
      maxEnergy: 150,
      dash: !genie,
      bonus: 10,
    }
    send({ type: 'control', roundId, data: first })
    await page.locator(genie ? '.ha-blast' : '.ha-shoot').waitFor()
    // Another tick with the same instructions must leave the live region alone.
    const message = await page.locator('.ha-status [role="status"]').evaluateHandle((el) => el.firstChild)
    send({ type: 'control', roundId, data: { ...first, hp: 99 } })
    await page
      .locator('.ha-status strong')
      .filter({ hasText: genie ? /^99 HP$/ : /^99 HP · 90 IQ$/ })
      .waitFor()
    assert.ok(await message.evaluate((node) => node.isConnected))
    await message.dispose()
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const box of await page
        .locator('.heart-pad button, .heart-pad select')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()))) {
        assert.ok(
          box.width >= 44 &&
            box.height >= 44 &&
            box.x >= 0 &&
            box.y >= 0 &&
            box.right <= width + 1 &&
            box.bottom <= height + 1,
          JSON.stringify({ roundId, width, height, box }),
        )
      }
    }
    await page.screenshot({ path: 'test-results/' + roundId + '.png' })
    if (genie) {
      assert.equal(await page.locator('.ha-gun small').textContent(), '12 / shot')
      await page.locator('.ha-pick-blast').selectOption('prism')
      await page.locator('.ha-pick-special').selectOption('mirror')
      await page.locator('.ha-pick-slam').selectOption('feint')
      await page.locator('.ha-special').tap()
      assert.equal(await page.locator('.ha-blast small').textContent(), '50 energy')
      assert.equal(await page.locator('.ha-left small').textContent(), '20 energy')
      assert.equal(await page.locator('.ha-goo small').textContent(), '30 energy')
      assert.equal(await page.locator('.ha-status b').textContent(), '100 / 150 ENERGY')
      const blast = await page.locator('.ha-blast').boundingBox()
      const x = blast.x + blast.width / 2,
        y = blast.y + blast.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 80, y)
      await page.mouse.up()
      await page.locator('.ha-goo').tap()
      await page.locator('.ha-left').tap()
    } else {
      await page.keyboard.down('ArrowLeft')
      const shoot = page.locator('.ha-shoot')
      const update = (tick, reload) =>
        send({
          type: 'control',
          roundId,
          data: { genie, tick, epoch: 4, hp: 100, ammo: reload ? 0 : 30, reload },
        })
      update(2, options.minigames.heartAttack.reloadSeconds / 2)
      await page.locator('.ha-reload').waitFor()
      assert.equal(await shoot.evaluate((b) => b.style.getPropertyValue('--loaded')), '0.5')
      await shoot.tap()
      update(3, 0)
      await page.locator('.ha-reload').waitFor({ state: 'detached' })
      assert.equal(await shoot.textContent(), 'Shoot')
      await page.locator('.ha-jump').tap()
      await page.keyboard.up('ArrowLeft')
    }
    await page.waitForTimeout(100)
    const data = inputs.filter((i) => i.roundId === roundId && i.type === 'control').map((i) => i.data)
    assert.ok(data.length && data.every((d) => d.epoch === 4))
    if (genie) {
      assert.ok(data.some((d) => d.type === 'special' && d.mode === 'mirror'))
      assert.ok(data.some((d) => d.type === 'blast' && d.mode === 'prism'))
      assert.ok(data.some((d) => d.type === 'release' && d.aim > 0.5))
      assert.deepEqual(
        data.slice(-4).map((d) => d.type),
        ['goo', 'release', 'left', 'release'],
      )
      assert.equal(data.at(-2).mode, 'feint')
    } else {
      assert.ok(data.some((d) => d.move === -1 && d.fire))
      assert.ok(data.some((d) => d.move === -1 && d.jump && !d.fire))
      assert.equal(data.at(-1).move, 0)
    }
  }
}

async function checkHostToss(page, origin) {
  await page.route('**/big-orange-heads-options.json', (route) => route.fulfill({ json: options }))
  await page.goto(new URL('/?demo=penguins', origin).href)
  const toss = page.locator('.snow-toss')
  // The still pose has palm underneath, curled fingers on the right and an exposed centre.
  const grip = await toss.evaluate((el) =>
    [...el.children].filter((part) => getComputedStyle(part).opacity === '1').map((part) => part.className),
  )
  assert.deepEqual(grip, ['grip', 'ball', 'grip'])
  const coverage = await toss.evaluate((el) => {
    const [back, front] = [...el.querySelectorAll('.grip')].map((canvas) => canvas.getContext('2d'))
    const solid = (ctx, x, y) => ctx.getImageData(x, y, 1, 1).data[3] > 128
    // Ball centre (252, 106), radius 94 in the hand's local coordinates.
    return [solid(back, 252, 204), solid(front, 290, 106), solid(front, 252, 106)]
  })
  assert.deepEqual(coverage, [true, true, false])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() =>
    document
      .querySelector('.snow-toss .ball')
      .getAnimations()[0]
      ?.effect.getTiming()
      .easing.startsWith('steps('),
  )
  const flight = await toss.evaluate((el) => {
    const ball = el.querySelector('.ball')
    const animations = el.getAnimations({ subtree: true })
    for (const animation of animations) animation.pause()
    return [400, 650, 900, 1150, 1400, 1500].map((ms) => {
      for (const animation of animations) animation.currentTime = ms + 1
      const y = new DOMMatrix(getComputedStyle(ball).transform).m42
      return {
        y,
        pose: [...el.querySelectorAll('canvas')].find((c) => getComputedStyle(c).opacity === '1')?.className,
      }
    })
  })
  assert.deepEqual(
    flight.map((f) => f.pose),
    ['palm', 'palm', 'palm', 'palm', 'curl', 'grip'],
  )
  const [release, rise, apex, fall, contact, recoil] = flight.map((f) => f.y)
  assert.ok(release === 0 && contact === 0 && recoil === 0 && apex < 0)
  // A ballistic throw covers three quarters of the rise in half the time.
  for (const y of [rise, fall]) assert.ok(Math.abs(y / apex - 0.75) < 0.01)
  await page.emulateMedia({ reducedMotion: 'reduce' })
}

async function checkReady(page) {
  const button = page.locator('.ready-cta:enabled')
  await button.waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await page.locator('.orrery, .phone-title, .perk').count(), 0)
  const moon = page.locator('.ready-moon')
  const hat = moon.locator('.sticker-horseRace .hat')
  await hat.waitFor()
  assert.match(await hat.evaluate((el) => getComputedStyle(el).animationName), /wave-up/)
  const sky = await page.locator('.phone').evaluate((el) => getComputedStyle(el).backgroundImage)
  assert.match(sky, /near.*far.*stars/)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const rect = await button.boundingBox()
    assert.ok(Math.abs(rect.x + rect.width / 2 - width / 2) < 1)
    const art = await moon.boundingBox()
    const bar = await page.locator('.phone-bar').boundingBox()
    assert.ok(Math.abs(art.x + art.width / 2 - width / 2) < 1)
    assert.ok(Math.abs((art.y + rect.y + rect.height) / 2 - height / 2) < 1)
    assert.ok(art.width >= (width < height ? 0.78 * width : 0.35 * height))
    assert.ok(art.y > bar.y + bar.height && art.y + art.height < rect.y)
    await page.screenshot({ path: 'test-results/phone-ready-' + width + '.png' })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await hat.evaluate((el) => getComputedStyle(el).animationName), 'none')
}

async function checkPenguinRecovery(page, { send, inputs }) {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => {
    window.fullscreenRequests = 0
    document.documentElement.requestFullscreen = async () => ++window.fullscreenRequests
  })
  // A failed terrain fetch should recover without rejoining the round.
  let failed = false
  await page.route('**/assets/sprites/penguins/snow1.webp', (route) => {
    if (failed || route.request().resourceType() !== 'fetch') return route.continue()
    failed = true
    return route.fulfill({ status: 503 })
  })
  const roundId = 'penguins'
  const match = {
    ...state,
    game: 'penguins',
    phase: 'showdown',
    genie: '',
    hearts: 0,
    twist: undefined,
    roundId,
  }
  send({ ...match, phase: 'showdownReady', ready: false })
  await page.locator('.rotate-phone').waitFor()
  await page.locator('.ready-moon .snow-toss').waitFor()
  const button = page.locator('.ready-cta:enabled')
  await button.waitFor()
  const hint = await page.locator('.rotate-phone').boundingBox()
  const rect = await button.boundingBox()
  assert.ok(hint.y > rect.y + rect.height && hint.y + hint.height < 568)
  await takeClicks(page)
  await button.tap()
  assert.match(await takeClicks(page, 1), /^ready-select-[1-5]$/)
  const data = {
    tick: 60,
    limit: 5400,
    epoch: 1,
    ending: 0,
    self: 0,
    reload: 72,
    pickups: ['bomb', 'burst', 'dynamite'],
    blasts: [],
    balls: [],
    players: [{ name: 'Pip', x: 0, y: 0, yaw: 0, index: 0, skin: 1, shot: -100, hit: -100, out: 0 }],
  }
  send(match)
  send({ type: 'control', roundId, data })
  const eyes = page.locator('.penguin-eyes')
  await page.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
  assert.equal(await page.locator('.ready-moon').count(), 0)
  assert(failed)
  assert(inputs.some((m) => m.type === 'ready' && m.roundId === roundId))
  assert.deepEqual(await eyes.boundingBox(), { x: 0, y: 0, width: 320, height: 568 })
  const world = page.locator('.penguin-pad .game-world')
  assert.deepEqual(await world.boundingBox(), await eyes.boundingBox())
  assert.equal(await world.evaluate((c) => getComputedStyle(c).pointerEvents), 'none')
  assert.equal(await world.evaluate((c) => c.getContext('webgl2').getContextAttributes().antialias), false)
  assert.equal(await eyes.evaluate((c) => c.getContext('2d').getImageData(0, 0, 1, 1).data[3]), 0)
  const aim = page.getByLabel('Aim & throw')
  await aim.click({ button: 'right' })
  assert.ok(!inputs.some((m) => m.roundId === roundId && m.data?.fire))
  await checkPenguinSticks(page)
  assert.equal(await page.evaluate(() => window.fullscreenRequests), 0)
  await page.evaluate(() => delete document.documentElement.requestFullscreen)
  assert.equal(await page.locator('.phone-bar, .penguin-pad .icon').filter({ visible: true }).count(), 0)
  assert(inputs.some((m) => m.roundId === roundId && m.data?.fire))
  await page.screenshot({ path: 'test-results/penguins-game.png' })
  const held = { ...data, weapon: 'bomb', pickup: 59 }
  send({ type: 'control', roundId, data: held })
  const power = page.getByRole('button', { name: 'Use Big Bomb' })
  await power.waitFor()
  await page.getByLabel('Aim & throw').tap()
  const uses = () => inputs.filter((m) => m.roundId === roundId && m.data?.type === 'power')
  assert.equal(uses().length, 0)
  await power.tap()
  await page.waitForTimeout(50)
  assert.deepEqual(
    uses().map((m) => m.data.pickup),
    [59],
  )
  const winner = { index: 0, name: 'Pip' }
  const summary = 'Last penguin standing'
  // All three pickup models must remain available after they leave the ice.
  send({
    type: 'control',
    roundId,
    data: {
      ...data,
      // End at the round limit so terrain loading time cannot skip the last fall.
      tick: data.limit,
      pickups: [],
      winner,
      summary,
      balls: ['bomb', 'dynamite', 'burst', undefined].map((weapon, i) => ({
        weapon,
        x: i * 2 - 3,
        y: -6,
        yaw: 0,
      })),
    },
  })
  await page.locator('.penguin-eyes[data-view="first-person-3d"][aria-label="Pip wins"]').waitFor()
  send({
    type: 'control',
    roundId,
    data: { ...data, tick: data.limit, pickups: [], winner, summary, ending: 38 },
  })
  await page
    .locator('.penguin-eyes[data-view="victory-3d"][aria-label="Pip wins"]')
    .waitFor({ timeout: 20000 })
}

const items = [
  { rarity: 'common', name: 'Top Speed', text: 'Raise your horse’s top speed by 15%.' },
  { rarity: 'common', name: 'Clear the Rail', text: 'Jump chance: 50% → 75%.' },
  {
    rarity: 'rare',
    name: 'Nitro Boost',
    text: 'Go 50% faster and break through hurdles for 2s. One charge per copy.',
  },
  { rarity: 'common', name: 'Banana Boost', text: 'Peels give 50% more speed for 1s per copy.' },
  {
    rarity: 'legendary',
    name: 'Banana Peel',
    text: 'Slow any horse to half speed for 1s. One throw per copy each race.',
  },
]
const wish = {
  ...state,
  phase: 'wish',
  genieMask: 'oni',
  genie: 'grant',
  genieName: 'Grant',
  player: { ...player, hasOrangeHead: true, iq: 0 },
  prompt: { id: 'five', picks: 2, locked: false, draft: [], items },
  until: 30000,
}

async function checkCollection(page, { send }) {
  const wishes = items.map((item, i) => ({ ...item, id: String(i) }))
  send({
    ...state,
    phase: 'reveal',
    wishes,
    player: { ...player, wishIds: ['0', ...wishes.map((w) => w.id)] },
  })
  await page.getByLabel('My wishes').click()
  const dialog = page.getByRole('dialog', { name: 'Your wishes' })
  await dialog.getByText('2× Top Speed').waitFor()
  const entries = dialog.locator('.entry')
  assert.equal(await entries.count(), items.length)
  assert.deepEqual(
    await entries.locator('small').allTextContents(),
    items.map((item) => item.rarity),
  )
  assert.equal(await dialog.locator('.entry[data-rarity=legendary] .sunbeams').count(), 1)
  await entries.last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/wish-book.png' })
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await dialog.evaluate((el) => (el.scrollTop = 0))
    const first = await entries.first().boundingBox(),
      second = await entries.nth(1).boundingBox()
    assert.equal(first.y === second.y, width > height)
    assert.ok(await dialog.evaluate((el) => el.scrollWidth === el.clientWidth))
    await entries.last().scrollIntoViewIfNeeded()
    const end = await entries.last().boundingBox()
    assert.ok(end.y + end.height <= height)
    assert.ok((await dialog.getByLabel('Close').boundingBox()).y >= 0)
  }
  await dialog.getByLabel('Close').click()
}

async function checkWishSlips(page, { send, inputs }) {
  await page.setViewportSize({ width: 390, height: 844 })
  send(wish)
  const choices = page.getByRole('region', { name: /Pick two wishes/i })
  const take = choices.getByRole('button', { name: 'Take both wishes' })
  await take.waitFor()
  await choices.locator('.genie-face[data-mask="oni"]').waitFor()
  assert.equal(await choices.locator('.genie-palm:visible').count(), 2)
  await checkTrails(choices)
  assert.equal(await choices.locator('.scrap-planet, .scrap-saturn, .scrap-human').count(), 0)
  assert.ok(await take.isDisabled())
  const paper = () =>
    choices
      .locator('.ticket')
      .evaluateAll((tickets) => tickets.map((ticket) => getComputedStyle(ticket, '::before').backgroundColor))
  const stock = await paper()
  assert.equal(new Set(stock).size, 3)
  assert.deepEqual(
    await choices.locator('.pick small').allTextContents(),
    items.map((item) => item.rarity),
  )
  const rays = choices.locator('.sunbeams')
  assert.equal(await rays.count(), 1)
  const animation = () => rays.evaluate((el) => getComputedStyle(el, '::before').animationName)
  assert.equal(await animation(), 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await animation(), 'wish-rays')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await takeClicks(page)
  const slots = [0, 4]
  for (const index of slots) {
    const pick = choices.getByRole('button', { name: new RegExp('Wish ' + (index + 1) + '\\.') })
    assert.ok((await pick.innerText()).includes(items[index].name))
    assert.ok((await pick.innerText()).includes(items[index].text))
    assert.equal(await pick.evaluate((el) => getComputedStyle(el).clipPath), 'none')
    assert.notEqual(
      await pick.locator('.ticket').evaluate((el) => getComputedStyle(el, '::before').clipPath),
      'none',
    )
    if (index !== 0) await pick.focus()
    const before = await pick.boundingBox()
    if (index === 0) await pick.tap()
    else await page.keyboard.press('Space')
    assert.equal(await pick.getAttribute('aria-pressed'), 'true')
    assert.deepEqual(await pick.boundingBox(), before)
    assert.equal(await pick.locator('.slot i').innerText(), String(index + 1))
    assert.ok(await pick.locator('.slot svg').isVisible())
  }
  assert.equal(await takeClicks(page, 2), 'wish-click,wish-click')
  assert.equal(await choices.locator('[aria-pressed=true]').count(), 2)
  assert.equal(await choices.locator('.selection-note').count(), 0)
  assert.match(await choices.locator('.time').innerText(), /^\d+s$/)
  assert.deepEqual(await paper(), stock)
  await page.screenshot({ path: 'test-results/selected-wishes.png' })
  await checkChoiceLayout(page, send, take)
  await take.tap()
  assert.equal(await takeClicks(page, 1), 'wish-select-legendary')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(
    inputs.filter((m) => m.type === 'choice' && m.confirm),
    [{ type: 'choice', id: wish.prompt.id, slots, confirm: true }],
  )
}

async function checkChoiceChanges(page, { send, inputs }) {
  const selected = () => page.locator('.pick[aria-pressed=true] b').allTextContents()
  const paused = { ...wish, now: wish.until - 5300, paused: true, prompt: { ...wish.prompt, draft: [2] } }
  await takeClicks(page)
  send(paused)
  await page.locator('.choices[inert]').waitFor()
  assert.deepEqual(await selected(), [items[2].name])
  await page.clock.fastForward(350)
  assert.equal(await page.locator('.choices .time').innerText(), '6s')
  send({ ...paused, paused: false })
  await page.locator('.choices:not([inert])').waitFor()
  await page.clock.fastForward(350)
  await page.locator('.choices:not([inert]) .time.urgent').filter({ hasText: /^5s$/ }).waitFor()
  await page.locator('.pick').first().tap()
  assert.deepEqual(await selected(), [items[0].name, items[2].name])
  // Restoring the rare draft is silent. Editing it uses ordinary clicks.
  await page.locator('.pick.rare').tap()
  await page.locator('.pick.rare').tap()
  assert.equal(await takeClicks(page, 3), 'wish-click,wish-click,wish-click')
  await page.getByRole('button', { name: 'Take both wishes' }).tap()
  assert.equal(await takeClicks(page, 1), 'wish-select-rare')
  // A new prompt starts from its own draft even if the previous offer still had local taps.
  const prompt = { ...wish.prompt, id: 'single', picks: 1, draft: [1] }
  send({ ...wish, prompt, player })
  await page.getByRole('button', { name: 'Take this wish' }).waitFor()
  assert.deepEqual(await selected(), [items[1].name])
  await page.getByRole('button', { name: 'Take this wish' }).tap()
  assert.match(await takeClicks(page, 1), /^wish-select-[1-5]$/)
  const partner = {
    ...prompt,
    id: 'single/partner',
    title: 'My Nakama',
    draft: [],
    items: ['Chris', 'Grant', 'Peaches', 'Olive', 'Pat', 'Sam'].map((name) => ({
      name,
      text: 'Share reloads',
    })),
  }
  send({ ...wish, game: 'heartAttack', prompt: partner, player })
  const link = page.getByRole('button', { name: 'Link reloads' })
  await link.waitFor()
  assert.deepEqual(await selected(), [])
  assert.ok(await link.isDisabled())
  await takeClicks(page)
  await page.locator('.pick').last().tap()
  await link.tap()
  assert.match(await takeClicks(page, 2), /^tarot-[1-3],tarot-[1-3]$/)
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(inputs.filter((m) => m.type === 'choice').at(-1), {
    type: 'choice',
    id: partner.id,
    slots: [5],
    confirm: true,
  })
  send({ ...wish, prompt: { ...partner, locked: true, draft: [5] }, player })
  await page.locator('.idle.locked').waitFor()
  for (const [phase, genie, title, action] of [
    ['game', 'pip', 'Choose a game', 'Choose game'],
    ['twist', 'pip', 'Pick a twist', 'Begin reign'],
  ]) {
    const offer = { ...prompt, id: phase + genie, items: [{ name: 'First' }, { name: 'Second' }] }
    send({ ...state, phase, genie, prompt: offer })
    await page.getByRole('region', { name: title }).getByRole('button', { name: action }).waitFor()
    assert.deepEqual(await selected(), ['Second'])
  }
}

async function checkChoiceLayout(page, send, take) {
  const cards = page.locator('.cards')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    {
      send(wish)
      const ribbon = await take.boundingBox()
      const list = await cards.boundingBox()
      const deadline = await page.locator('.choices .time').boundingBox()
      assert.ok(deadline.y >= 0 && deadline.y + deadline.height <= list.y)
      assert.ok(list.height >= 100 && list.y + list.height <= ribbon.y)
      assert.ok(ribbon.height >= 44 && ribbon.y + ribbon.height <= height)
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height)
      assert.equal(await page.locator('.pick[aria-pressed=true]').count(), 2)
      // Slot five stays focused through rotations and updates.
      await page.waitForFunction(() => {
        const current = document.querySelector('.pick:last-child:focus')
        if (!current) return false
        const slip = current.getBoundingClientRect()
        const list = current.parentElement.getBoundingClientRect()
        return slip.top >= list.top && slip.bottom <= list.bottom
      })
    }
    const before = await take.boundingBox()
    await page.locator('.pick').first().scrollIntoViewIfNeeded()
    await page.locator('.pick').last().scrollIntoViewIfNeeded()
    assert.ok(await cards.evaluate((el) => el.scrollHeight <= el.clientHeight || el.scrollTop > 0))
    assert.deepEqual(await take.boundingBox(), before)
    await page.screenshot({ path: 'test-results/wish-offer-' + width + '.png' })
  }
}

async function checkShowdown(page, { send, inputs }) {
  const roundId = 'steer'
  send({ ...state, game: 'bumperBalls', phase: 'showdown', roundId, genie: 'grant' })
  const arena = {
    radius: 1,
    metal: [],
    falls: [],
    players: [
      { id: 'pip', name: 'Pip', seat: 2, x: 0, y: 0, r: 0.1 },
      { id: 'kit', name: 'Kit', seat: 3, x: 0.7, y: 0, r: 0.1 },
    ],
  }
  const update = (time) => send({ type: 'control', roundId, data: { arena, time, epoch: 1, genieSeat: 1 } })
  update(0)
  const world = page.locator('.showdown-field .game-world')
  await world.waitFor()
  await page.waitForFunction(() => document.querySelector('.showdown-field .game-world')?.height === 384)
  const screen = page.getByLabel('Drag to steer', { exact: true })
  const box = await screen.boundingBox()
  assert.deepEqual(await world.boundingBox(), box)
  await screen.evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const clear = ctx.clearRect.bind(ctx)
    canvas.draws = 0
    ctx.clearRect = (...args) => {
      canvas.draws++
      clear(...args)
    }
  })
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 45, y, { steps: 4 })
  await page.mouse.up()
  assert.equal(await screen.evaluate((c) => c.draws), 0)
  // No more steering while the last opponent is still falling.
  arena.falls.push({ ...arena.players.pop(), vx: 1, vy: 0, start: 1, splash: 1.3 })
  update(1.1)
  await page.getByText('Watch the arena.', { exact: true }).waitFor()
  const sent = inputs.length
  await page.mouse.down()
  await page.mouse.move(x - 45, y)
  await page.mouse.up()
  assert.equal(inputs.length, sent)
  // A failed scene is released without replacing the steering surface.
  await world.evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  update(2)
  await world.waitFor({ state: 'detached' })
  assert.ok(await screen.evaluate((c) => c.draws > 0))
  const steer = inputs.filter((i) => i.roundId === roundId && i.data?.kind === 'steer')
  assert.ok(steer.some((i) => i.data.x > 0))
  assert.equal(steer.at(-1).data.x, 0)
}

async function checkChess(page, { send, inputs }) {
  const roundId = 'chess'
  send({ ...state, game: 'asyncChess', roundId, genie: 'grant' })
  const board = Array(64).fill(null)
  board[3] = { piece: 'r' }
  board[4] = { piece: 'n' }
  board[11] = { piece: 'p' }
  const data = {
    board,
    side: 'humans',
    now: 850,
    until: 0,
    moveCooldown: 0,
    pieceCooldown: 1500,
    deadline: 60000,
    last: [],
    moves: { trade: true },
  }
  send({ type: 'control', roundId, data })
  const trade = page.locator('.ar-trade')
  const square = (i) => page.locator('.ar-square').nth(i)
  await trade.waitFor()
  const pieceArt = async (i) => {
    const model = square(i).locator('.ar-model')
    await model.waitFor()
    return model.evaluate((el) => getComputedStyle(el, '::before').backgroundImage)
  }
  const black = await Promise.all([3, 4, 11].map(pieceArt))
  assert.equal(new Set(black).size, 3)
  assert.ok(black.every((image) => image.includes('-still.webp')))
  assert.equal(await page.locator('.ar-turning').count(), 0)
  assert.equal(await page.locator('.ar-clock').count(), 2)
  assert.equal(await square(7).locator('.ar-file').textContent(), 'h')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    assert.ok((await square(3).boundingBox()).y > (await square(11).boundingBox()).y)
    await trade.tap()
    await square(3).tap()
    assert.ok(await square(11).evaluate((el) => el.classList.contains('ar-legal')))
    await trade.tap()
    assert.equal(await page.locator('.ar-legal').count(), 0)
  }
  await trade.tap()
  await square(3).tap()
  await square(11).tap()
  await page.locator('.ar-note').filter({ hasText: 'Checking' }).waitFor()
  const before = await square(3).boundingBox()
  const swapped = [...board]
  swapped[3] = { ...board[11], readyAt: 11500 }
  swapped[11] = { ...board[3], readyAt: 11500 }
  send({
    type: 'control',
    roundId,
    data: {
      ...data,
      now: 10000,
      until: 13000,
      moveCooldown: 3000,
      board: swapped,
      last: [3, 11],
    },
  })
  await trade.filter({ hasText: 'Trade places' }).waitFor()
  const bar = page.getByRole('progressbar', { name: 'Cooldown' })
  await bar.waitFor()
  assert.equal(await page.locator('.ar-cooling').count(), 2)
  assert.match(await bar.innerText(), /^\d+\.\ds$/)
  assert.equal(await bar.locator('.ar-cooldown-time').evaluate((el) => getComputedStyle(el).fontSize), '14px')
  const track = bar.locator('.cc-progress-bar-component')
  assert.equal((await track.boundingBox()).height, 16)
  assert.equal(
    await track.evaluate((el) => getComputedStyle(el.firstChild).backgroundColor),
    'rgb(129, 182, 76)',
  )
  assert.deepEqual(await square(3).boundingBox(), before)
  await page.clock.fastForward(3100)
  await bar.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.ar-cooling').count(), 0)
  assert.deepEqual(await square(3).boundingBox(), before)
  assert.deepEqual(
    inputs.filter((i) => i.type === 'control' && i.roundId === roundId).map((i) => i.data),
    [{ from: 3, to: 11, trade: true }],
  )
  // Both arrivals in a Marching Orders turn share one host update.
  const marched = Array(64).fill(null)
  marched[18] = { piece: 'p', readyAt: 16500 }
  marched[19] = { piece: 'p', readyAt: 16500 }
  send({
    type: 'control',
    roundId,
    data: { ...data, now: 15000, board: marched, last: [11, 19, 10, 18] },
  })
  await square(18).locator('.ar-arrived').waitFor()
  assert.equal(await square(19).locator('.ar-arrived').count(), 1)
  assert.equal(await page.locator('.ar-square.ar-last').count(), 4)
  const genieRound = 'chess-genie'
  send({ ...state, game: 'asyncChess', roundId: genieRound })
  // Eight seats with An Army of Pawns.
  const tall = Array(112).fill(null)
  tall[108] = { piece: 'K' }
  tall[1] = { piece: 's', stolen: true }
  tall[2] = { piece: 'p' }
  send({ type: 'control', roundId: genieRound, data: { ...data, side: 'genie', board: tall, moves: {} } })
  await square(111).waitFor()
  assert.match(await pieceArt(108), /white-k\.webp/)
  assert.equal(await square(108).locator('.ar-model.ar-turning').count(), 1)
  assert.equal(await pieceArt(1), black[1].replace('-still.webp', '.webp'))
  assert.equal(await square(1).locator('.ar-model.ar-turning').textContent(), '銀')
  assert.equal(await pieceArt(2), black[2])
  assert.equal(await square(2).locator('.ar-turning').count(), 0)
  assert.equal(
    await square(108)
      .locator('.ar-model')
      .evaluate((el) => getComputedStyle(el, '::before').animationName),
    'none',
  )
  assert.equal(await square(0).locator('.ar-rank').textContent(), '14')
  const avatar = (side) =>
    page.locator('.ar-team .scrap-' + side).evaluate((el) => getComputedStyle(el).backgroundImage)
  assert.notEqual(await avatar('genie'), await avatar('human'))
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const bar = await page.locator('.phone-bar').boundingBox()
    const grid = await page.locator('.ar-board').boundingBox()
    assert.ok(grid.y >= bar.y + bar.height && grid.y + grid.height <= height)
    assert.ok((await square(108).boundingBox()).y > (await square(0).boundingBox()).y)
    await square(108).tap()
    await square(108).tap()
  }
  // A late strip must never repaint a square after its occupant changes.
  let release
  const loading = new Promise((resolve) => {
    release = resolve
  })
  await page.route(
    '**/white-q.webp',
    async (route) => {
      await loading
      await route.continue()
    },
    { times: 1 },
  )
  const requested = page.waitForRequest('**/white-q.webp')
  const refresh = () =>
    send({ type: 'control', roundId: genieRound, data: { ...data, side: 'genie', board: tall, moves: {} } })
  tall[3] = { piece: 'Q' }
  refresh()
  await requested
  await square(3).locator('.ar-fallback').waitFor()
  tall[3] = { piece: 'p' }
  tall[4] = { piece: 'Q' }
  refresh()
  assert.equal(await pieceArt(3), black[2])
  release()
  assert.match(await pieceArt(4), /white-q\.webp/)
  assert.equal(await pieceArt(3), black[2])
}

async function checkHandoff(page, { send }) {
  await page.setViewportSize({ width: 320, height: 568 })
  // A human watching the Genie should see the same mask between decisions and at reveal.
  for (const phase of ['game', 'twist', 'reveal']) {
    send({ ...state, phase, genie: 'grant', genieName: 'Grant', genieMask: 'oni' })
    await checkMask(page.locator(`.phone[data-phase="${phase}"] .idle .genie-face[data-mask="oni"]`))
  }
  // The individual winner uses the public mask, including the incoming Genie after a showdown.
  const result = { ...state, game: 'heartAttack', phase: 'wish', genieMask: 'oni' }
  const cue = { kind: 'result', winner: 'Grant wins!', side: 'genie' }
  send({ ...result, genie: 'grant', genieName: 'Grant', cue })
  await page.locator('.winner-mask[src$="/masks/oni/genie.webp"]').waitFor()
  send({ ...result, cue: { ...cue, winner: 'Humans win!', side: 'humans' } })
  await page.locator('.round-banner .hash-brown').waitFor()
  assert.equal(await page.locator('.winner-mask').count(), 0)
  send({ ...result, phase: 'handoff', genieMask: 'cat', cue: { kind: 'result', winner: 'Pip wins!' } })
  await page.locator('.winner-mask[src$="/masks/cat/genie.webp"]').waitFor()
  send({ ...state, phase: 'handoff', genieMask: 'cat', until: 3600 })
  const name = page.locator('.genie-name')
  await page.getByRole('heading', { name: 'Pip is the Genie' }).waitFor()
  const scraps = name.locator('.confetti[aria-hidden="true"]')
  assert.equal(await scraps.isVisible(), false)
  const face = page.locator('.idle .genie-face[data-mask="cat"]')
  const human = page.locator('.incoming-player')
  await checkMask(face)
  assert.equal(await human.isVisible(), false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await scraps.waitFor()
  const poses = await page.locator('.spirit-handoff').evaluate((mascot) => {
    const player = mascot.querySelector('.incoming-player')
    const mask = mascot.querySelector('.genie-face')
    const lamp = mascot.querySelector('.genie-lamp')
    const animations = mascot.getAnimations({ subtree: true })
    for (const animation of animations) animation.pause()
    return [0, 600, 1100, 1600, 1750, 2400].map((time) => {
      for (const animation of animations) animation.currentTime = time
      const box = player.getBoundingClientRect()
      return {
        y: box.y + box.height / 2,
        width: box.width,
        human: getComputedStyle(player).visibility,
        mask: getComputedStyle(mask).visibility,
        lamp: getComputedStyle(lamp).opacity,
      }
    })
  })
  const [start, arrived, midway, beforeTurn, turning, revealed] = poses
  assert.ok(start.y > arrived.y && start.width < arrived.width)
  assert.deepEqual(midway, arrived)
  assert.deepEqual(beforeTurn, arrived, 'Hold the human portrait still for one second before turning')
  assert.ok(turning.width < arrived.width)
  assert.equal(arrived.human, 'visible')
  assert.equal(arrived.mask, 'hidden')
  assert.equal(arrived.lamp, '0')
  assert.equal(revealed.human, 'hidden')
  assert.equal(revealed.mask, 'visible')
  assert.equal(revealed.lamp, '1')
  const [origin, high, low] = await scraps
    .locator('i')
    .first()
    .evaluate((piece) => {
      const [animation] = piece.getAnimations()
      animation.pause()
      const { delay, duration } = animation.effect.getTiming()
      return [0, 0.25, 0.9].map((progress) => {
        animation.currentTime = delay + duration * progress
        return piece.getBoundingClientRect().y
      })
    })
  assert.ok(high < origin && low > origin)
  send({ ...state, phase: 'game', genieMask: 'cat' })
  await name.waitFor({ state: 'detached' })
  await human.waitFor({ state: 'detached' })
  await checkMask(face)
  await page.emulateMedia({ reducedMotion: 'reduce' })
}

async function checkMobileFullscreen(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true })
  page.setDefaultTimeout(6000)
  await page.routeWebSocket('**/ws', () => {})
  await page.addInitScript(() => {
    const request = Element.prototype.requestFullscreen
    window.attempts = 0
    Element.prototype.requestFullscreen = function () {
      if (++window.attempts === 1) return Promise.reject(new TypeError('Gesture required'))
      return request.call(this)
    }
  })
  await page.goto(origin)
  const prompt = page.getByRole('dialog', { name: 'Display' })
  await prompt.getByRole('button', { name: 'Go fullscreen' }).tap()
  await page.getByRole('button', { name: 'Exit fullscreen' }).waitFor()
  await page.evaluate(() => document.exitFullscreen())
  const button = page.getByRole('button', { name: 'Fullscreen', exact: true })
  await button.waitFor()
  assert.equal(await page.evaluate(() => window.attempts), 2)
  await page.reload()
  await prompt.getByRole('button', { name: 'Not now' }).tap()
  await button.tap()
  await page.getByRole('button', { name: 'Exit fullscreen' }).waitFor()
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }))
  await page.reload()
  await page.locator('.topline').waitFor()
  assert.equal(await page.evaluate(() => window.attempts), 0)
  assert.equal(await prompt.count(), 0)
  assert.equal(await button.count(), 0)
  await page.close()
}

async function checkVictoryTilt(page, { send, inputs }) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const victory = { ...state, phase: 'victory' }
  const tilt = (beta, gamma) =>
    page.evaluate(
      ([beta, gamma]) => {
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma }))
      },
      [beta, gamma],
    )
  send({ ...victory, genie: 'other' })
  await page.locator('.phone[data-phase="victory"]:not([data-genie])').waitFor()
  const spin = page.getByRole('button', { name: 'Spin', exact: true })
  assert.equal(await spin.count(), 0)
  await tilt(60, 90)
  send(victory)
  await page.locator('.phone[data-phase="victory"][data-genie]').waitFor()
  await tilt(60, 90)
  await tilt(60, -90)
  await expectTilt(-30)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const box = await spin.boundingBox()
    assert.ok(box.height >= 44 && box.y + box.height <= height)
  }
  await spin.click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expectTilt(0)
  assert.deepEqual(
    inputs.filter((m) => m.type === 'spin'),
    [{ type: 'spin', session: state.session }],
  )
  async function expectTilt(angle) {
    for (let i = 0; i < 50 && inputs.at(-1)?.tilt !== angle; i++) await page.waitForTimeout(20)
    assert.equal(inputs.at(-1)?.tilt, angle)
  }
  assert.deepEqual(
    inputs.filter((m) => m.type === 'victoryTilt').map((m) => m.tilt),
    [-30, 0],
  )
}

// Each group has its own session, clock and input history.
async function controller(browser, origin, check, join = joinPhone) {
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  await page.clock.install()
  const phone = await connect(page, origin, join)
  await check(page, phone)
  await page.close()
  assert.deepEqual(errors, [])
}

async function checkRoundControls(page, phone) {
  phone.send({ ...state, phase: 'ready', ready: false })
  await page.locator('.ready-cta').waitFor()
  const name = page.locator('.phone-bar strong')
  await name.dblclick()
  assert.equal(await page.evaluate(() => getSelection().toString()), '')
  assert.equal(
    await name.evaluate((el) =>
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    ),
    false,
  )
  await checkReady(page)
  await checkGeen(page, phone, state, sizes)
}

async function checkGames(page, phone) {
  await checkHeart(page, phone)
  await checkPenguinRecovery(page, phone)
  await checkTempleLanes(page, phone, state, sizes)
  await checkShowdown(page, phone)
  await checkChess(page, phone)
}

async function checkIntermission(page, phone) {
  await checkCollection(page, phone)
  await checkWishSlips(page, phone)
  await checkChoiceChanges(page, phone)
  await checkHandoff(page, phone)
  await checkVictoryTilt(page, phone)
  // A saved seat skips the Join gesture. Even a denied retry must leave the lobby usable.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = async () => {
      throw new TypeError('Fullscreen denied')
    }
  })
  await page.reload()
  await page.getByRole('button', { name: 'Go fullscreen' }).tap()
  await page.getByRole('button', { name: 'Continue' }).tap()
  await page.getByRole('button', { name: 'Tap to wave' }).tap()
}

async function checkHost(browser, origin) {
  const host = await browser.newPage({ reducedMotion: 'reduce' })
  await checkHostToss(host, origin)
  await host.close()
  await checkMobileFullscreen(browser, origin)
}

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] })
  const origin = server.resolvedUrls.local[0]
  const checks = [
    controller(browser, origin, checkRoundControls, checkLobby),
    controller(browser, origin, checkGames),
    controller(browser, origin, checkIntermission),
    checkHost(browser, origin),
  ]
  // Each demo renders a host and a phone. Keep those off the shared GPU
  // while the controller checks are sampling frames on CI.
  if (!process.env.CI) checks.push(checkDemo(browser, origin, options))
  await Promise.all(checks)
  if (process.env.CI) await checkDemo(browser, origin, options)
  console.log('Passed · demo, phone rotation, controller input, personal wish selection and Genie handoff')
} finally {
  await browser?.close()
  await server.close()
}
