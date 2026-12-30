// Integration test for the transport, independent of React and the browser build.
// Run from the project root after cargo build --manifest-path server/Cargo.toml.
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { chromium } from 'playwright'

const code = stripTypeScriptTypes(await readFile(new URL('../src/net.ts', import.meta.url), 'utf8'))
const port = process.env.TEST_PORT || '18544'
const localOnly = process.env.BOH_LOCAL_ONLY === '1'
const origin = (localOnly ? 'http' : 'https') + '://127.0.0.1:' + port
const executable = new URL(
  './target/debug/orange-host' + (process.platform === 'win32' ? '.exe' : ''),
  import.meta.url,
)
const flags = ['--port', port, '--ip', '127.0.0.1']
if (localOnly) flags.push('--http')
const server = spawn(fileURLToPath(executable), flags, {
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(([code]) => {
      throw Error('Rust server exited before startup (' + code + ')')
    }),
  ])
  browser = await chromium.launch()
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  context.setDefaultTimeout(12000)
  if (localOnly)
    await context.addInitScript(() => {
      window.RTCPeerConnection = undefined
    })
  await context.route(origin + '/net.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: code }),
  )
  async function page() {
    const tab = await context.newPage()
    tab.on('pageerror', (err) => console.error(err))
    tab.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text())
    })
    await tab.goto(origin + '/config.json')
    await tab.evaluate(async () => {
      window.net = await import('/net.js')
    })
    return tab
  }
  const host = await page()
  await host.evaluate(() => {
    window.inputs = []
    window.roster = []
    window.transitions = []
    window.link = net.createHost({
      lobby: (id, url) => {
        window.room = id
        window.originUrl = url
      },
      seats: (seats) => {
        window.roster = seats
        transitions.push(seats.map((seat) => seat.connected))
      },
      error: console.error,
      input: (id, payload, delivery) => inputs.push({ id, payload, delivery }),
    })
  })
  await host.waitForFunction(() => window.room)
  const room = await host.evaluate(() => window.room)
  assert.equal(await host.evaluate(() => originUrl), origin)
  const join = async (tab, name) =>
    tab.evaluate(
      ({ name, room }) => {
        window.messages = []
        window.player = null
        window.failure = null
        window.link = net.createPhone(room, name, {
          status: console.log,
          connected: (id, name) => (window.player = { id, name }),
          disconnected: () => (window.player = null),
          receive: (data, via) => messages.push({ data, via }),
          error: (error) => (window.failure = error),
        })
      },
      { name, room },
    )
  const phones = await Promise.all(
    Array.from({ length: 8 }, async (_, i) => {
      const phone = await page()
      await join(phone, 'Tester ' + i)
      await phone.waitForFunction(() => window.player)
      return phone
    }),
  )
  await host.waitForFunction(
    (route) =>
      roster.length === 8 &&
      roster.every((seat) => seat.connected && seat.rtt !== null && seat.route.includes(route)),
    localOnly ? 'Local server' : 'host/host',
  )
  const ids = await Promise.all(phones.map((phone) => phone.evaluate(() => player.id)))
  assert.equal(new Set(ids).size, 8)
  console.log(
    'Eight ' + (localOnly ? 'local socket' : 'direct RTC') + ' connections with round-trip samples.',
  )
  await Promise.all(
    phones.map((phone, i) =>
      phone.evaluate((i) => {
        for (let n = 0; n < 60; n++) {
          link.send({ i, n }, 'fast')
          link.send({ i, n })
        }
      }, i),
    ),
  )
  await host.waitForFunction(() => inputs.filter((m) => m.delivery === 'reliable').length >= 480)
  const inputs = await host.evaluate(() => window.inputs)
  ids.forEach((id, i) => {
    const reliable = inputs.filter((m) => m.id === id && m.delivery === 'reliable')
    assert.deepEqual(
      reliable.map((m) => m.payload),
      Array.from({ length: 60 }, (_, n) => ({ i, n })),
    )
    assert(inputs.some((m) => m.id === id && m.delivery === 'fast'))
  })
  await host.evaluate((id) => {
    link.send(id, 'private')
    link.lock(true)
  }, ids[0])
  await phones[0].waitForFunction(() => messages[0]?.data === 'private')
  for (const phone of phones.slice(1)) assert.deepEqual(await phone.evaluate(() => messages), [])
  const visitor = await page()
  await join(visitor, 'Tester 0')
  await visitor.waitForFunction(() => window.failure)
  assert.match(await visitor.evaluate(() => failure), /progress/)
  console.log('Reliable and fast traffic, private delivery and locked lobby passed.')
  const token = await phones[0].evaluate(() => Object.entries(sessionStorage)[0])
  await visitor.evaluate(([key, value]) => sessionStorage.setItem(key, value), token)
  await host.evaluate(() => (window.transitions = []))
  await join(visitor, 'Replacement')
  await visitor.waitForFunction(() => window.player)
  assert.deepEqual(await visitor.evaluate(() => player), {
    id: ids[0],
    name: 'Tester 0',
  })
  await phones[0].waitForFunction(() => window.failure)
  assert.equal(await phones[0].evaluate((room) => net.savedName(room), room), undefined)
  assert.equal(await visitor.evaluate((room) => net.savedName(room, true), room), 'Tester 0')
  await host.waitForFunction(
    () => transitions.some((t) => t.includes(false)) && roster.every((s) => s.connected),
  )
  await visitor.evaluate(() => link.close())
  await host.waitForFunction(() => roster.some((s) => !s.connected))
  await visitor.reload()
  await visitor.evaluate(async () => {
    window.net = await import('/net.js')
  })
  await join(visitor, 'Reloaded')
  await visitor.waitForFunction(() => window.player)
  assert.equal(await visitor.evaluate(() => player.id), ids[0])
  await host.waitForFunction(() => roster.every((s) => s.connected))
  await host.evaluate((id) => {
    link.lock(false)
    link.remove(id)
  }, ids[0])
  await visitor.waitForFunction(() => window.failure)
  await host.waitForFunction(() => roster.length === 7)
  assert.equal(await visitor.evaluate((room) => net.savedName(room, true), room), undefined)
  // WebRTC APIs may be unavailable on an HTTP phone. The fallback must
  // preserve seat identity, private messages and reliability for that seat.
  const touch = await page()
  await touch.evaluate(() => {
    window.RTCPeerConnection = undefined
  })
  await join(touch, 'Touch')
  await touch.waitForFunction(() => window.player)
  const touchId = await touch.evaluate(() => player.id)
  await host.waitForFunction(
    (id) => roster.some((s) => s.id === id && s.connected && s.route.includes('Local server')),
    touchId,
  )
  await touch.evaluate(() => {
    link.send('tilt', 'fast')
    link.send('launched')
  })
  await host.waitForFunction(
    (id) =>
      inputs.some((m) => m.id === id && m.payload === 'launched' && m.delivery === 'reliable') &&
      inputs.some((m) => m.id === id && m.payload === 'tilt' && m.delivery === 'fast'),
    touchId,
  )
  await host.evaluate((id) => link.send(id, 'just for you'), touchId)
  await touch.waitForFunction(() => messages[0]?.data === 'just for you')
  assert.deepEqual(await phones[1].evaluate(() => messages), [])
  if (!localOnly) console.log('Mixed direct and local WebSocket routes passed.')
  await host.evaluate(() => link.close())
  await phones[1].waitForFunction(() => window.failure)
  console.log('Active replacement, disconnect, refresh, removal and host shutdown passed.')
} finally {
  await browser?.close()
  server.kill()
}
