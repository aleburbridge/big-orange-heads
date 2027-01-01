// Exercise the built controller with deterministic host packets, including combinations
// that are hard to arrange in a live room. tests/play.mjs covers real multiplayer.
import { strict as assert } from 'node:assert'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { checkGenieTiming, checkTrails } from './genie.mjs'

const options = JSON.parse(await readFile('spec/big-orange-heads-options.json', 'utf8'))
const sizes = [
  [320, 568],
  [390, 844],
  [812, 375],
  [568, 320],
]
const player = {
  id: 'pip',
  name: 'Pip',
  stats: options.startingStats,
  hasOrangeHead: false,
  wishIds: [],
}
const state = {
  type: 'state',
  session: 'test',
  phase: 'playing',
  game: 'phoneThrow',
  roundId: 'throw',
  number: 1,
  genie: 'pip',
  genieName: 'Pip',
  genieousness: 0,
  humanity: 0,
  now: 0,
  roundStart: 0,
  until: 0,
  ready: true,
  paused: false,
  player,
  wishes: [],
}
const bonus = {
  gold: 90,
  notice: { text: 'Bet placed · 10 gold', until: 2600 },
}

async function connect(page, origin) {
  let socket
  const inputs = []
  await page.addInitScript(() => {
    window.RTCPeerConnection = undefined
    if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = async () => 'granted'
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
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    const join = await page.locator('form button:not(.secondary)').boundingBox()
    assert.ok(join.x >= 0 && join.x + join.width <= width && join.y + join.height <= height)
  }
  await page.locator('#name').fill(player.name)
  await page.locator('form button:not(.secondary)').click()
  await page.locator('.buzz').waitFor()
  send({ type: 'init', session: state.session, options })
  return { send, inputs }
}

async function checkOrrery(page) {
  const sky = page.locator('.orrery')
  const pose = () => sky.locator('.layers').evaluate((el) => getComputedStyle(el).transform)
  const button = page.locator('.ready-cta')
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
    await page.screenshot({ path: 'test-results/orrery-' + width + '.png' })
  }
  const still = await pose()
  const hit = await button.boundingBox()
  await page.mouse.move(10, 20)
  assert.equal(await pose(), still)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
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
}

// Sample the actual sprite cells at 20 fps, independent of screen refresh rate.
async function checkStickerMotion(icon, game) {
  const page = icon.page()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: no-preference)').matches)
  if (game === 'horseRace') await checkGenieTiming(icon.locator('.hat'), 1)
  else await checkGenieTiming(icon.locator('> span'), 3)
  const frames = await icon.evaluate((root, race) => {
    const prop = root.querySelector('.prop')
    const hat = root.querySelector('.hat')
    const hand = root.querySelector('.gesture')
    const thumb = root.querySelector('.thumb')
    const animations = root.getAnimations({ subtree: true })
    for (const a of animations) a.pause()
    return Array.from({ length: race ? 24 : 40 }, (_, i) => {
      for (const a of animations) a.currentTime = i * 50 + 25
      if (!race)
        return {
          cell: getComputedStyle(hand).backgroundPositionX,
          phone: getComputedStyle(prop).visibility,
          between:
            Number(getComputedStyle(prop).zIndex) > (Number(getComputedStyle(hand).zIndex) || 0) &&
            Number(getComputedStyle(prop).zIndex) < Number(getComputedStyle(thumb).zIndex),
          aligned:
            getComputedStyle(hand).transform === getComputedStyle(thumb).transform &&
            getComputedStyle(hand).backgroundPositionX === getComputedStyle(thumb).backgroundPositionX,
        }
      const wave = new DOMMatrix(getComputedStyle(hat).transform)
      return {
        cell: getComputedStyle(prop, '::before').backgroundPositionX,
        rider: new DOMMatrix(getComputedStyle(prop, '::after').transform).f,
        base: getComputedStyle(prop).transform,
        angle: wave.b,
        lift: wave.f,
        reach: parseFloat(getComputedStyle(hat).translate),
      }
    })
  }, game === 'horseRace')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const cells = frames.map((f) => f.cell)
  if (game === 'horseRace') {
    assert.equal(new Set(cells).size, 24)
    assert.ok(frames.every((f) => f.base === 'none' && f.angle === 0))
    assert.ok(frames[5].rider > frames[17].rider)
    // The alternate animation reverses at frame 15. Test the interior of the sweep.
    for (let i = 1; i < 15; i++) {
      assert.ok(frames[i].lift < frames[i - 1].lift)
      assert.ok(frames[i].reach > frames[i - 1].reach)
    }
    assert.ok(frames[16].lift > frames[15].lift && frames[16].reach < frames[15].reach)
  } else {
    assert.ok(frames.every((f) => f.aligned && (f.phone === 'hidden' || f.between)))
    assert.equal(new Set(cells).size, 2)
    assert.equal(cells[0], cells[31])
    assert.notEqual(cells[0], cells[10])
    assert.ok(frames.every((f) => (f.phone === 'hidden') === (f.cell === cells[0])))
  }
}

async function checkOrientation(page, { send, inputs }) {
  const turn = page.getByText('Hold your phone sideways')
  const ready = page.locator('.ready-cta:enabled')
  const wishes = page.getByRole('button', { name: 'My wishes' })
  const longName = { ...player, name: 'W'.repeat(24) }
  for (const [game, phase, genie, sideways, hint] of [
    ['heartAttack', 'ready', 'pip', true, 'Release Mega Blast'],
    ['heartAttack', 'ready', 'grant', true, 'Hold Shoot'],
    ['thingThing', 'ready', 'pip', true, 'Find the keycard'],
    ['thingThing', 'ready', 'grant', true, 'Touch the Genie'],
    ['horseRace', 'ready', 'pip', false],
    ['horseRace', 'ready', 'grant', false],
    ['punching', 'ready', 'pip', false],
    ['punching', 'ready', 'grant', false],
    ['dontSpill', 'ready', 'pip', false],
    ['templeRun', 'ready', 'pip', false],
    ['penguins', 'ready', 'pip', true],
    ['penguins', 'ready', 'grant', true],
    ['horseRace', 'showdownReady', 'grant', true, 'Drag to steer'],
    ['horseRace', 'showdownReady', 'pip', false, 'Tap the gold strip'],
    ['asyncChess', 'ready', 'pip', false, 'Tap a piece'],
    ['phoneThrow', 'ready', 'pip', false, 'Keep a firm grip'],
  ]) {
    const roundId = phase + game + genie
    send({ ...state, phase, genie, genieMask: 'oni', game, roundId, ready: false, player: longName })
    const role = genie === 'pip' ? '[data-genie]' : ':not([data-genie])'
    const art = phase === 'ready' ? '.sticker-' + game : '.mascot'
    await page
      .locator('.phone[data-phase="' + phase + '"]' + role + ' .phone-title ' + art)
      .waitFor({ state: 'attached' })
    await ready.waitFor()
    if (hint) assert.ok((await page.locator('.phone-title p').textContent()).includes(hint), roundId)
    if (phase === 'ready') {
      const icon = page.locator('.phone-title ' + art)
      const layers = await icon
        .locator('> span')
        .evaluateAll((nodes) =>
          nodes.map(
            (node) =>
              getComputedStyle(
                node,
                node.matches('.phone[data-genie] .sticker-horseRace .prop') ? '::after' : null,
              ).backgroundImage,
          ),
        )
      assert.ok(
        layers.every((image) => image !== 'none'),
        roundId,
      )
      if (game === 'punching') {
        const gloves = genie === 'pip' ? /masks\/oni\/glove\.webp/ : /art\/humanGlove\.webp/
        assert.match(layers[1], gloves, roundId)
        assert.match(layers[2], gloves, roundId)
        assert.equal(layers[0].includes('/art/human.webp'), genie !== 'pip', roundId)
      } else if (game === 'horseRace' && genie !== 'pip') {
        assert.equal(layers.length, 1)
        assert.match(layers[0], /race\/runners\.png/)
      } else {
        assert.ok(
          layers.some((image) => image.includes('/masks/oni/')),
          roundId,
        )
      }
      if (game === 'horseRace' && genie === 'pip') {
        const horse = await icon
          .locator('.prop')
          .evaluate((el) => getComputedStyle(el, '::before').backgroundImage)
        assert.match(horse, /race\/ganondorf\.webp/)
        const hat = icon.locator('.hat')
        assert.ok(await hat.isVisible())
        assert.match(await hat.evaluate((el) => getComputedStyle(el).backgroundImage), /oni\/hat\.webp/)
      }
      if (game === 'phoneThrow') {
        assert.match(layers[1], /oni\/throw\.webp/)
        assert.equal(layers[2], layers[1])
        assert.equal(
          await icon.locator('.thumb').evaluate((el) => getComputedStyle(el).backgroundPositionY),
          '100%',
        )
      }
      assert.equal(await icon.evaluate((el) => el.getAnimations({ subtree: true }).length), 0, roundId)
      if (genie === 'pip' && (game === 'horseRace' || game === 'phoneThrow')) {
        await checkStickerMotion(icon, game)
      }
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const box = await ready.boundingBox()
      // A full-length name can shrink the wish book button on a narrow phone.
      for (const target of [box, await wishes.boundingBox()]) {
        assert.ok(target.width >= 44 && target.height >= 44, roundId)
        assert.ok(target.x >= 0 && target.x + target.width <= width, roundId)
        assert.ok(target.y >= 0 && target.y + target.height <= height, roundId)
      }
      assert.equal(await turn.isVisible(), sideways && height > width, roundId)
      if (await turn.isVisible()) {
        const cue = await turn.boundingBox()
        assert.ok(cue.y > 0 && cue.y + cue.height <= box.y)
      }
    }
  }
  // In landscape the thumbs flank the meters even with a receipt on screen.
  const match = { ...state, game: 'thingThing', roundId: 'sticks' }
  send(match)
  send({
    type: 'control',
    roundId: match.roundId,
    data: { genie: true, epoch: 1, tick: 1, hp: 100, maxHp: 100, weapon: 'Pistol', ammo: 8, capacity: 12 },
  })
  const sticks = page.locator('.tt-base')
  await sticks.last().waitFor()
  const left = await sticks.first().boundingBox()
  const right = await sticks.last().boundingBox()
  const meter = await page.locator('.tt-meters').boundingBox()
  assert.ok(left.x + left.width <= meter.x && right.x >= meter.x + meter.width)
  send({ ...match, bonus })
  await page.locator('.extra-notice').waitFor()
  assert.deepEqual(await sticks.first().boundingBox(), left)
  assert.deepEqual(await sticks.last().boundingBox(), right)
  const controls = await page.locator('.tt-pad').boundingBox()
  assert.ok(controls.y + controls.height <= page.viewportSize().height)
  await page.screenshot({ path: 'test-results/arena-landscape.png' })
  for (const [width, height] of [
    [568, 320],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height })
    send({ ...match, cue: { kind: 'countdown', count: 3 } })
    const overlay = page.locator('.cue-countdown')
    await overlay.waitFor()
    assert.deepEqual(await overlay.boundingBox(), { x: 0, y: 0, width, height })
    send(match)
    await overlay.waitFor({ state: 'hidden' })
    const client = await page.context().newCDPSession(page)
    const touches = []
    for (const [id, locator] of [sticks.first(), sticks.last(), page.locator('.tt-jump')].entries()) {
      const b = await locator.boundingBox()
      touches.push({ id: id + 1, x: b.x + b.width * (id === 2 ? 0.5 : 0.75), y: b.y + b.height * 0.5 })
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: touches.slice(0, 2) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await client.detach()
    await page.waitForTimeout(100)
    const packets = inputs.filter((m) => m.roundId === 'sticks' && m.data).map((m) => m.data)
    assert.ok(packets.some((m) => m.jump && m.move > 0 && m.ax > 0))
    assert.ok(packets.some((m) => !m.jump && m.move > 0 && m.ax > 0))
    assert.deepEqual([packets.at(-1).move, packets.at(-1).ax, packets.at(-1).jump], [0, 0, false])
    inputs.length = 0
  }
}

async function checkHeart(page, { send, inputs }) {
  for (const genie of [true, false]) {
    const roundId = genie ? 'heart-genie' : 'heart-human'
    send({ ...state, game: 'heartAttack', roundId, genie: genie ? 'pip' : 'grant' })
    send({ type: 'control', roundId, data: { genie, tick: 1, epoch: 4, hp: 100, energy: 100, ammo: 30 } })
    await page.locator(genie ? '.ha-blast' : '.ha-shoot').waitFor()
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const box of await page
        .locator('.heart-pad button')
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
      const blast = await page.locator('.ha-blast').boundingBox()
      const x = blast.x + blast.width / 2,
        y = blast.y + blast.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 80, y)
      await page.mouse.up()
      await page.locator('.ha-left').tap()
    } else {
      await page.keyboard.down('ArrowLeft')
      await page.locator('.ha-shoot').tap()
      await page.locator('.ha-jump').tap()
      await page.keyboard.up('ArrowLeft')
    }
    await page.waitForTimeout(100)
    const data = inputs.filter((i) => i.roundId === roundId && i.type === 'control').map((i) => i.data)
    assert.ok(data.length && data.every((d) => d.epoch === 4))
    if (genie) {
      assert.equal(data[0].type, 'blast')
      assert.ok(data.some((d) => d.type === 'release' && d.aim > 0.5))
      assert.equal(data.at(-1).type, 'left')
    } else {
      assert.ok(data.some((d) => d.move === -1 && d.fire))
      assert.ok(data.some((d) => d.move === -1 && d.jump && !d.fire))
      assert.equal(data.at(-1).move, 0)
    }
  }
}

async function checkOffers(page, { send }) {
  const ready = { ...state, phase: 'ready', game: 'thingThing', ready: false, roundId: 'offers' }
  const offers = [
    { kind: 'betNow', prediction: { multiplier: 2 }, label: 'You will lose the next minigame.' },
    { kind: 'dragon' },
    { kind: 'confusingColorTap', challenge: { word: 1, ink: 2 } },
    { kind: 'bopIt', challenge: { step: 0, actions: ['up', 'left'] } },
    { kind: 'simonSays', challenge: { step: 0, respondAt: 0, order: [2, 1, 0] } },
  ]
  for (const [id, deal] of offers.entries()) {
    const offer = { ...deal, id, until: 12000 }
    if (deal.challenge) offer.challenge = { ...deal.challenge, kind: deal.kind, start: 0, until: 12000 }
    send({ ...ready, bonus: { ...bonus, gold: 3000, offer } })
    if (!deal.challenge) await page.locator('.extra-' + deal.kind + ' .extra-invite').click()
    const card = page.locator('.extra-open.extra-' + deal.kind)
    await card.waitFor()
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const blocked = await card.locator('button, input').evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const { x, y, width: w, height: h } = node.getBoundingClientRect()
            return (
              w < 44 ||
              h < 44 ||
              x < 0 ||
              y < 0 ||
              x + w > innerWidth ||
              y + h > innerHeight ||
              !node.contains(document.elementFromPoint(x + w / 2, y + h / 2))
            )
          })
          .map((node) => node.className),
      )
      assert.deepEqual(blocked, [], deal.kind + ' at ' + width)
    }
  }
}

async function checkPlaying(page, phone) {
  await page.setViewportSize({ width: 568, height: 320 })
  const ready = { ...state, phase: 'ready', ready: false, roundId: 'ready-throw' }
  phone.send(ready)
  const actions = page.locator('.mo-mode, .ready-cta')
  await page.locator('.ready-cta:enabled').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await checkOrrery(page)
  const bounds = () => actions.evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().toJSON()))
  const initial = await bounds()
  assert.equal(initial.length, 2)
  for (const rect of initial) assert.ok(rect.top >= 0 && rect.height >= 44 && rect.bottom <= 320)
  phone.send({ ...ready, bonus: { ...bonus, gold: 3000, offer: { id: 5, kind: 'dragon', until: 11000 } } })
  await page.locator('.extra-invite').waitFor()
  assert.deepEqual(await bounds(), initial)
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 320)

  const games = {
    phoneThrow: { type: 'begin', attempts: 1, max: 30, deadline: 30000, used: 0, height: 0 },
    punching: { type: 'begin', score: 0, sensitivity: 1, gap: 150 },
    dontSpill: { type: 'begin', score: 100, tolerance: 8, rate: 1 },
    horseRace: { choices: [1, 3, 4], picked: 0, seats: 4, seconds: 30 },
    asyncChess: {
      board: Array.from('........pppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR', (piece) =>
        piece === '.' ? null : { piece, ready: 0 },
      ),
      side: 'humans',
      deadline: 60000,
      until: 0,
      last: [],
    },
  }
  for (const [game, data] of Object.entries(games)) {
    const match = { ...state, game, roundId: game, genie: 'grant', genieName: 'Grant' }
    phone.send(match)
    phone.send({ type: 'control', roundId: game, data })
    await checkPadSpace(page, match)
    assert.equal(await page.locator('.orrery .planets').isVisible(), false)
    await checkNotice(page, phone, match, data)
  }
}

// An accepted bet can leave a receipt on screen for the first 2.6 seconds of play.
async function checkNotice(page, { send, inputs }, match, data) {
  const notice = page.locator('.extra-notice')
  const pad = page.locator('.mo-pad, .ar-picks, .ar-board')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const heights = []
    let baseline
    for (const expiry of match.game === 'phoneThrow' ? ['before', 'during', 'after'] : ['before']) {
      const roundId = [match.game, width, expiry].join('-')
      const round = { ...match, roundId }
      send({ ...round, bonus })
      send({ type: 'control', roundId, data })
      await notice.waitFor()
      const start = await pad.boundingBox()
      baseline ??= start
      assert.deepEqual(start, baseline)
      const expire = async () => {
        send(round)
        await notice.waitFor({ state: 'hidden' })
        assert.deepEqual(await pad.boundingBox(), baseline)
      }
      if (expiry === 'before') await expire()
      if (match.game !== 'phoneThrow') continue

      await pad.evaluate((el) => el.click())
      await page.evaluate(() =>
        window.dispatchEvent(
          Object.assign(new Event('devicemotion'), {
            acceleration: { x: 0, y: 0, z: 6 },
            accelerationIncludingGravity: { x: 0, y: 0, z: 15.8 },
          }),
        ),
      )
      if (expiry === 'during') await expire()
      await page.locator('.mo-call').filter({ hasText: 'Launched' }).waitFor()
      if (expiry === 'after') await expire()
      const launches = inputs.filter((m) => m.roundId === roundId && m.data?.type === 'launch')
      assert.equal(launches.length, 1)
      heights.push(launches[0].data.height)
    }
    if (heights.length) assert.equal(new Set(heights).size, 1)
  }
}

async function checkPadSpace(page, match) {
  const pad = page.locator('.mo-pad, .ar-picks, .ar-board')
  await pad.waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const initial = await pad.boundingBox()
    const controls = await page.locator('.mo-controls, .ar-picks, .ar-board').boundingBox()
    assert.ok(controls.y + controls.height <= height)
    assert.ok(initial.height >= (match.game === 'horseRace' ? 44 : 130))
    await page.screenshot({ path: 'test-results/' + match.game + '-pad-' + width + '.png' })
    if (match.game === 'horseRace') {
      const choices = page.locator('.ar-pick')
      assert.equal(await choices.count(), 3)
      for (const choice of await choices.all()) {
        const hit = await choice.boundingBox()
        assert.ok(hit.width >= 44 && hit.height >= 44 && hit.y + hit.height <= height)
      }
    }
    if (match.game === 'asyncChess') {
      await page.getByRole('button', { name: 'a7 Black pawn' }).tap()
      assert.deepEqual(await pad.boundingBox(), initial)
      assert.ok(initial.width >= Math.min(240, width - 28))
      const note = await page.locator('.ar-note').boundingBox()
      assert.ok(note.y + note.height <= height)
    }
    assert.deepEqual(await pad.boundingBox(), initial)
  }
}

// Landscape controls must work without changing the browser window.
async function checkPenguinRecovery(page, { send, inputs }) {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => {
    window.fullscreenRequests = 0
    document.documentElement.requestFullscreen = async () => ++window.fullscreenRequests
  })
  // A failed terrain fetch should recover without rejoining the round.
  let failed = false
  await page.route(
    '**/penguins/snow1.jpg',
    (route) => {
      failed = true
      return route.fulfill({ status: 503 })
    },
    { times: 1 },
  )
  const roundId = 'penguins'
  const match = { ...state, game: 'penguins', roundId }
  send({ ...match, phase: 'ready', ready: false })
  await page.locator('.ready-cta:enabled').tap()
  const data = {
    tick: 60,
    limit: 5400,
    epoch: 1,
    ending: 0,
    self: 0,
    reload: 36,
    pickups: ['bomb', 'burst', 'dynamite'],
    blasts: [],
    balls: [],
    players: [{ name: 'Pip', x: 0, y: 0, yaw: 0, genie: true, skin: 0, shot: -100, hit: -100, out: 0 }],
  }
  send({ ...match, bonus })
  send({ type: 'control', roundId, data })
  const eyes = page.locator('.penguin-eyes')
  await page.locator('.penguin-eyes[data-view="first-person-3d"]').waitFor()
  assert(failed)
  assert(inputs.some((m) => m.type === 'ready' && m.roundId === roundId))
  assert.deepEqual(await eyes.boundingBox(), { x: 0, y: 0, width: 320, height: 568 })
  await page.getByLabel('Aim & throw').tap()
  assert.equal(await page.evaluate(() => window.fullscreenRequests), 0)
  await page.evaluate(() => delete document.documentElement.requestFullscreen)
  await page.locator('.extra-notice').waitFor()
  assert.equal(await page.locator('.phone-bar, .penguin-pad .icon').filter({ visible: true }).count(), 0)
  assert(inputs.some((m) => m.roundId === roundId && m.data?.fire))
  await page.screenshot({ path: 'test-results/penguins-notice.png' })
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
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const fired = { ...data, tick: 61, players: [{ ...data.players[0], shot: 61 }] }
  send({ type: 'control', roundId, data: fired })
  await page.locator('.penguin-hand[data-pose="palm"]').waitFor()
  send({ type: 'control', roundId, data: { ...fired, tick: 76 } })
  await page.locator('.penguin-hand[data-pose="grip"]').waitFor()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // All three pickup models must remain available after they leave the ice.
  send({
    type: 'control',
    roundId,
    data: {
      ...data,
      // End at the round limit so terrain loading time cannot skip the last fall.
      tick: data.limit,
      pickups: [],
      winner: 'genie',
      summary: 'All humans fell',
      balls: ['bomb', 'dynamite', 'burst', undefined].map((weapon, i) => ({
        weapon,
        genie: true,
        x: i * 2 - 3,
        y: -6,
        yaw: 0,
      })),
    },
  })
  await page.locator('.penguin-eyes[data-view="first-person-3d"][aria-label="Genie wins"]').waitFor()
  send({
    type: 'control',
    roundId,
    data: { ...data, tick: data.limit, pickups: [], winner: 'genie', summary: 'All humans fell', ending: 38 },
  })
  await page.locator('.penguin-eyes[data-view="victory-3d"][aria-label="Genie wins"]').waitFor()
}

async function checkTempleNotice(page, { send, inputs }) {
  const match = { ...state, game: 'templeRun', roundId: 'temple' }
  const data = {
    tick: 180,
    seed: 42,
    epoch: 0,
    lane: 0,
    x: 0,
    distance: 4,
    speed: 6,
    xp: 2,
    collected: [],
    recovering: 0,
    jump: 0,
    roll: 0,
    ending: 0,
  }
  send(match)
  send({ type: 'control', roundId: match.roundId, data })
  const pad = page.locator('.temple-pad')
  const receipt = page.locator('.extra-notice')
  await pad.waitFor()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const bounds = await pad.boundingBox()
    send({ ...match, bonus })
    await receipt.waitFor()
    assert.deepEqual(await pad.boundingBox(), bounds)
    assert.ok(await pad.evaluate((el) => document.elementFromPoint(innerWidth / 2, 42) === el))
    send(match)
    await receipt.waitFor({ state: 'hidden' })
    assert.ok(await pad.evaluate((el) => document.elementFromPoint(innerWidth / 2, 42) === el))
    assert.deepEqual(await pad.boundingBox(), bounds)
  }
  await pad.press('ArrowLeft')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  const moves = inputs.filter((m) => m.type === 'control' && m.roundId === match.roundId)
  assert.deepEqual(
    moves.map((m) => m.data.swipe),
    ['left'],
  )
}

async function checkPachinko(page, { send, inputs }) {
  const match = { ...state, phase: 'showdown', roundId: 'showdown', humanity: 12 }
  const board = { remaining: 46, tokens: 1, balls: [], last: '', closed: false }
  function update(changes = {}) {
    send({
      type: 'control',
      roundId: match.roundId,
      data: {
        epoch: 0,
        time: 0,
        genieSeat: 2,
        arena: {
          players: [
            { id: 'grant', name: 'Grant', seat: 1, x: -0.5, y: 0, r: 0.091 },
            { id: 'olive', name: 'Olive', seat: 3, x: 0.5, y: 0, r: 0.091 },
            { id: 'peaches', name: 'Peaches', seat: 4, x: 0, y: 0.5, r: 0.091 },
          ],
          metal: [],
          radius: 1,
        },
        board: { ...board, ...changes },
      },
    })
  }
  send(match)
  update()
  const strip = page.getByRole('button', { name: 'Drop a ball' })
  const canvas = page.getByLabel('Pachinko drop board')
  const toggle = page.locator('.showdown-pad .action')
  const drops = () => inputs.filter((m) => m.data?.kind === 'drop').map((m) => m.data.x)
  await strip.waitFor()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const hit = await strip.boundingBox()
    const field = await canvas.boundingBox()
    assert.ok(hit.height >= 44 && hit.y >= 0 && field.y + field.height <= height)
    assert.equal(hit.x, field.x)
    assert.equal(hit.width, field.width)
    await strip.tap({ position: { x: hit.width * 0.25, y: 41 } })
    await canvas.tap({ position: { x: 10, y: 2 } })
    await toggle.click()
    assert.equal(await strip.isVisible(), false)
    await toggle.click()
    await strip.waitFor()
  }
  assert.equal(drops().length, sizes.length)
  for (const x of drops()) assert.ok(Math.abs(x - 0.25) < 0.01)

  await strip.press('Home')
  await strip.press('ArrowLeft')
  await strip.press('ArrowRight')
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await strip.press('End')
  await strip.press('ArrowRight')
  await strip.press('ArrowLeft')
  await strip.press('Space')
  send({ ...match, paused: true })
  await page.locator('.showdown-drop:disabled').waitFor()
  assert.deepEqual(drops().slice(sizes.length), [0.05, 0.95])
  send(match)
  await page.locator('.showdown-drop:enabled').waitFor()
  update({ remaining: 0 })
  assert.ok(await page.getByRole('button', { name: 'No balls left' }).isDisabled())
  update({ closed: true })
  assert.ok(await page.getByRole('button', { name: 'Drops closed' }).isDisabled())
  const human = { ...match, roundId: 'steer', genie: 'grant', ball: 2 }
  send(human)
  send({
    type: 'control',
    roundId: human.roundId,
    data: {
      epoch: 0,
      time: 0,
      genieSeat: 1,
      arena: {
        players: [{ id: 'pip', name: 'Pip', seat: 2, x: 0, y: 0, r: 0.091 }],
        metal: [],
        radius: 1,
      },
    },
  })
  const stick = page.locator('.showdown-stick')
  await stick.waitFor()
  await page.getByText('Pip · You’re ball 2').waitFor()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const field = await page.getByLabel('Drag to steer').boundingBox()
    const pad = await stick.boundingBox()
    assert.equal(field.width, Math.min(width, height))
    assert.ok(pad.x >= 0 && pad.y >= 0 && pad.x + pad.width <= width && pad.y + pad.height <= height)
  }
  const ring = await stick.boundingBox()
  await page.mouse.move(ring.x + ring.width / 2, ring.y + ring.height / 2)
  await page.mouse.down()
  await page.mouse.move(ring.x + ring.width, ring.y + ring.height / 2)
  await page.mouse.up()
  await page.waitForTimeout(50)
  const steering = inputs.filter((m) => m.data?.kind === 'steer')
  assert.ok(steering.some((m) => m.data.x > 0))
  assert.equal(steering.at(-1).data.x, 0)
}

const items = [
  { name: 'Leftmost Wish', text: 'Every time you choose wish #1, gain 2 IQ.' },
  {
    name: 'Middle Management',
    text: 'Pick the middle wish for +25 gold.',
  },
  { name: 'Freshly Squeezed', text: 'Whenever another player gets a big orange head, collect 40 gold.' },
  {
    name: 'Fluent in Wingdings',
    rarity: 'legendary',
    text: 'Whenever you choose a wish written in Wingdings, gain 5 shared Genieousness or 1 Humanity as Genie.',
  },
  { name: 'The Comeback Kid', text: 'Lose a round, then win the next for +2 strength.' },
]
const wish = {
  ...state,
  phase: 'wish',
  genieMask: 'oni',
  genie: 'grant',
  genieName: 'Grant',
  player: { ...player, hasOrangeHead: true, stats: { ...player.stats, iq: 0 } },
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
  await dialog.getByText('2× Leftmost Wish').waitFor()
  const entries = dialog.locator('.entry')
  assert.equal(await entries.count(), items.length)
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
  assert.equal(await choices.locator('[aria-pressed=true]').count(), 2)
  assert.equal(await choices.locator('.selection-note').count(), 0)
  assert.match(await choices.locator('.time').innerText(), /^\d+s$/)
  await page.screenshot({ path: 'test-results/selected-wishes.png' })
  await checkChoiceLayout(page, send, take)
  await take.tap()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(
    inputs.filter((m) => m.type === 'choice' && m.confirm),
    [{ type: 'choice', id: wish.prompt.id, slots, confirm: true }],
  )
}

async function checkChoiceChanges(page, { send }) {
  const selected = () => page.locator('.pick[aria-pressed=true] b').allTextContents()
  const paused = { ...wish, paused: true, prompt: { ...wish.prompt, draft: [2] } }
  send(paused)
  await page.locator('.choices[inert]').waitFor()
  assert.deepEqual(await selected(), [items[2].name])
  send({ ...paused, paused: false })
  await page.locator('.choices:not([inert])').waitFor()
  await page.locator('.pick').first().tap()
  assert.deepEqual(await selected(), [items[0].name, items[2].name])
  // A new prompt starts from its own draft even if the previous offer still had local taps.
  const prompt = { ...wish.prompt, id: 'single', picks: 1, draft: [1] }
  send({ ...wish, prompt, player })
  await page.getByRole('button', { name: 'Take this wish' }).waitFor()
  assert.deepEqual(await selected(), [items[1].name])
  send({ ...wish, prompt: { ...prompt, locked: true }, player })
  await page.locator('.idle.locked').waitFor()
  for (const [phase, genie, title, action] of [
    ['partner', 'pip', 'Choose a partner', 'Confirm partner'],
    ['vote', 'grant', 'Vote for a perk', 'Cast vote'],
    ['vote', 'pip', 'Pick a perk', 'Take this perk'],
  ]) {
    const offer = { ...prompt, id: phase + genie, items: [{ name: 'First' }, { name: 'Second' }] }
    send({ ...state, phase, genie, prompt: offer })
    await page.getByRole('region', { name: title }).getByRole('button', { name: action }).waitFor()
    assert.deepEqual(await selected(), ['Second'])
  }
}

async function checkChoiceLayout(page, send, take) {
  const busy = { ...bonus, offer: { id: 5, kind: 'dragon', until: 11000 } }
  const cards = page.locator('.cards')
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const extras of [undefined, bonus, busy]) {
      send({ ...wish, bonus: extras })
      if (extras === busy) await page.locator('.extra-invite').waitFor()
      else if (extras) await page.locator('.extra-notice').waitFor()
      else await page.locator('.extra-feed').waitFor({ state: 'hidden' })
      const ribbon = await take.boundingBox()
      const list = await cards.boundingBox()
      const deadline = await page.locator('.choices .time').boundingBox()
      assert.ok(deadline.y >= 0 && deadline.y + deadline.height <= list.y)
      assert.ok(list.height >= 100 && list.y + list.height <= ribbon.y)
      assert.ok(ribbon.height >= 44 && ribbon.y + ribbon.height <= height)
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height)
      assert.equal(await page.locator('.pick[aria-pressed=true]').count(), 2)
      // Slot five stays focused through rotations, receipts and offers.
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
    assert.ok(await cards.evaluate((el) => el.scrollTop > 0))
    assert.deepEqual(await take.boundingBox(), before)
    await page.screenshot({ path: 'test-results/wish-offer-' + width + '.png' })
  }
}

async function checkHandoff(page, { send }) {
  await page.setViewportSize({ width: 320, height: 568 })
  send({ ...state, phase: 'handoff', until: 3600 })
  const name = page.locator('.genie-name')
  await page.getByRole('heading', { name: 'Pip is the Genie' }).waitFor()
  const scraps = name.locator('.confetti[aria-hidden="true"]')
  assert.equal(await scraps.isVisible(), false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await scraps.waitFor()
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
  send({ ...state, phase: 'spin' })
  await name.waitFor({ state: 'detached' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
}

async function checkTimedBonuses(page, phone) {
  await page.clock.install({ time: new Date(0) })
  await page.clock.pauseAt(new Date(10000))
  await page.setViewportSize({ width: 390, height: 844 })
  await checkSimonSays(page, phone)
  await checkBubbles(page, phone)
  await page.clock.resume()
}

async function checkSimonSays(page, { send }) {
  const kind = 'simonSays'
  const challenge = { kind, start: 5000, respondAt: 9200, until: 19200, step: 0, order: [2, 1, 0, 3, 1, 2, 0] }
  const offer = { id: 2, kind, until: 12000, challenge }
  send({ ...state, phase: 'reveal', bonus: { gold: 100, offer } })
  const card = page.locator('.extra-open.extra-simonSays')
  await card.waitFor()
  for (let seconds = 5; seconds > 0; seconds--) {
    await card.getByText('Starts in ' + seconds + 's').waitFor()
    assert.equal(await card.locator('.lit').count(), 0)
    assert.equal(await card.locator('.extra-swatches button:disabled').count(), 4)
    await page.clock.fastForward(1000)
  }
  await card.getByText('Watch 1 / 7').waitFor()
  assert.equal(await card.locator('.lit').textContent(), 'Blue')
  await page.clock.fastForward(4200)
  await card.getByText('Your turn · 0 / 7').waitFor()
  assert.equal(await card.locator('.extra-swatches button:enabled').count(), 4)
}

async function checkBubbles(page, { send, inputs }) {
  const kind = 'popAllTheBubbles'
  const { count, lifetimeSeconds, spawnIntervalMs } = options.popups[kind]
  const lifetime = lifetimeSeconds * 1000
  const challenge = {
    kind,
    start: 0,
    until: lifetime + (count - 1) * spawnIntervalMs,
    popped: Array(count).fill(false),
    cells: Array.from({ length: 12 }, (_, i) => i),
  }
  const first = page.getByRole('button', { name: 'Bubble 1', exact: true })
  const art = first.locator('span')
  const cue = () => art.evaluate((el) => getComputedStyle(el, '::before').content)
  for (const reducedMotion of ['reduce', 'no-preference']) {
    await page.emulateMedia({ reducedMotion })
    const offer = { id: 3, kind, until: 12000, challenge }
    send({ ...state, phase: 'reveal', bonus: { gold: 100, offer } })
    await first.waitFor()
    const hit = await first.boundingBox()
    const start = await art.boundingBox()
    assert.ok(hit.width >= 44 && hit.height >= 44)
    if (reducedMotion === 'reduce') {
      assert.equal(await cue(), '"2s"')
      assert.equal(await page.locator('.extra-clock i').isVisible(), false)
    }
    // Release where the shrinking illustration no longer covers the button.
    await page.mouse.move(hit.x + 3, hit.y + hit.height / 2)
    await page.mouse.down()
    await page.clock.fastForward(lifetime - 100)
    assert.deepEqual(await first.boundingBox(), hit)
    if (reducedMotion === 'reduce') {
      assert.deepEqual(await art.boundingBox(), start)
      assert.equal(await cue(), '"1s"')
    } else {
      assert.ok((await art.boundingBox()).width < start.width)
      assert.equal(await cue(), 'none')
    }
    await page.mouse.up()
    await page.clock.fastForward(150)
    await first.waitFor({ state: 'hidden' })
  }
  assert.deepEqual(
    inputs.filter((m) => m.data?.op === 'answer').map((m) => m.data.value),
    [0, 0],
  )
  // Keep the target fixed if a receipt arrives while the bubble is held.
  challenge.cells.reverse()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const offer = { id: width, kind, until: 12000, challenge }
    send({ ...wish, bonus: { gold: 100, offer } })
    await first.waitFor()
    const hit = await first.boundingBox()
    assert.ok(hit.y + hit.height <= height && hit.x + hit.width <= width)
    assert.ok(hit.width >= 44 && hit.height >= 44)
    await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2)
    await page.mouse.down()
    send({ ...wish, bonus: { ...bonus, offer } })
    await page.locator('.extra-notice').waitFor()
    assert.deepEqual(await first.boundingBox(), hit)
    const tray = await page.locator('.extra-notice').boundingBox()
    const grid = await page.locator('.extra-bubbles').boundingBox()
    assert.ok(grid.x >= 0 && grid.y >= 0 && grid.y + grid.height <= height)
    assert.ok(tray.x + tray.width <= grid.x || tray.y + tray.height <= grid.y)
    await page.mouse.up()
    await page.clock.fastForward(100)
    const answers = inputs.filter((m) => m.data?.op === 'answer' && m.data.id === offer.id)
    assert.deepEqual(
      answers.map((m) => m.data.value),
      [0],
    )
    send(wish)
    await first.waitFor({ state: 'hidden' })

    // Deal the first bubble into every cell with a receipt visible. A grid
    // inside the viewport can still be clipped or covered by another control.
    const positions = new Set()
    for (const cell of challenge.cells) {
      const cells = [cell, ...challenge.cells.filter((n) => n !== cell)]
      const deal = { ...offer, id: width + 1 + cell, challenge: { ...challenge, cells } }
      send({ ...wish, bonus: { ...bonus, offer: deal } })
      const position = await first.evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect()
        const target = document.elementFromPoint(x + width / 2, y + height / 2)
        return width >= 44 && height >= 44 && button.contains(target) ? [x, y].join(',') : null
      })
      assert.ok(position, 'Unreachable bubble cell ' + cell + ' at width ' + width)
      positions.add(position)
      send(wish)
      await first.waitFor({ state: 'hidden' })
    }
    assert.equal(positions.size, challenge.cells.length)
  }
}

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await mkdir('test-results', { recursive: true })
  browser = await chromium.launch()
  const page = await browser.newPage({ reducedMotion: 'reduce', hasTouch: true })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  const phone = await connect(page, server.resolvedUrls.local[0])
  await checkOrientation(page, phone)
  await checkHeart(page, phone)
  await checkOffers(page, phone)
  await checkPlaying(page, phone)
  await checkPenguinRecovery(page, phone)
  await checkTempleNotice(page, phone)
  await checkPachinko(page, phone)
  await checkCollection(page, phone)
  await checkWishSlips(page, phone)
  await checkChoiceChanges(page, phone)
  await checkHandoff(page, phone)
  await checkTimedBonuses(page, phone)
  assert.deepEqual(errors, [])
  console.log(
    'Passed · phone rotation, nine game stickers, timed offers, Pachinko aiming, wishes, Genie confetti and fixed bubble targets',
  )
} finally {
  await browser?.close()
  await server.close()
}
