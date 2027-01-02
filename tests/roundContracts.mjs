import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { modelGeometry } from '../scripts/genie-geometry.mjs'

// Real controllers and hosts on one clock. A detached DOM keeps this
// protocol check independent of GPU speed and physical screen size.
const server = await createServer({
  configFile: false,
  plugins: [modelGeometry()],
  cacheDir: 'node_modules/.vite-round-tests',
  server: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/contracts?muted', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto(new URL('contracts?muted', server.resolvedUrls.local[0]).href)
  const results = await page.evaluate(async () => {
    const { games, minigames, showdowns } = await import('/src/catalog.ts')
    const { Session } = await import('/src/session.ts')
    const { countdownSeconds, flightMs } = await import('/src/messages.ts')
    const { phoneSession } = await import('/src/phoneSession.ts')
    const { readyState } = await import('/src/demo/scenario.ts')
    const { DemoBot } = await import('/src/demo/bots.ts')
    const { default: options } = await import('/spec/big-orange-heads-options.json')
    const frames = new Map()
    let next = 0
    window.requestAnimationFrame = (fn) => {
      frames.set(++next, fn)
      return next
    }
    window.cancelAnimationFrame = (key) => frames.delete(key)
    const signals = new Set()
    const add = EventTarget.prototype.addEventListener
    EventTarget.prototype.addEventListener = function (name, fn, options) {
      if (this === window || this === document || this instanceof MediaQueryList) {
        if (options?.signal) signals.add(options.signal)
      }
      add.call(this, name, fn, options)
    }
    const results = []
    for (const game of Object.keys(minigames)) {
      function check(value, label) {
        if (!value) throw Error(game + ' — ' + label)
      }
      let seed = 42
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
      const state = readyState(options, game)
      let time = 0
      performance.now = () => time
      const screen = document.createElement('div')
      const seats = new Map()
      for (const [i, { id }] of state.players.entries()) {
        const root = document.createElement('div')
        const seat = { id, root, bot: new DemoBot(i, undefined, random) }
        seat.phone = phoneSession(
          root,
          (packet) => session.input(id, packet),
          ({ match }) => {
            seat.match = match
          },
        )
        seats.set(id, seat)
      }
      // Count the game's own result and replay it to check Session's settlement guard.
      const definition = minigames[game]
      const start = definition.start
      let finishes = 0
      let repeatResult
      definition.start = (round, ...args) =>
        start(
          {
            ...round,
            finish(result) {
              finishes++
              repeatResult = () => round.finish(result)
              repeatResult()
            },
          },
          ...args,
        )
      const session = new Session(state, {
        games,
        screen,
        random,
        roundScreens: true,
        silent: true,
        clock: () => time,
        changed() {},
        send(id, packet, delivery) {
          const seat = seats.get(id)
          if (packet.type === 'control') {
            seat.frame = packet.data
            seat.delivery = delivery
            seat.bot.receive(packet.roundId, structuredClone(packet.data))
          }
          if (packet.type === 'state') check(packet.player.id === id, 'wrong private seat')
          seat.phone.receive(structuredClone(packet))
        },
      })
      function step(ms) {
        time += ms
        session.tick()
        for (const [key, fn] of [...frames]) if (frames.delete(key)) fn(time)
      }
      session.start()
      await Promise.resolve()
      const { roundId } = session.view()
      for (const seat of seats.values()) {
        check(seat.match?.setup === 'ready' && seat.root.childElementCount, 'controller setup ' + seat.id)
        session.input(seat.id, { type: 'ready', roundId })
      }
      check(screen.childElementCount, 'empty host')
      check(session.view().cue?.kind === 'enter', 'missing entrance')
      step(flightMs)
      if (definition.introMs) {
        check(session.view().cue?.kind === 'intro', 'missing intro')
        step(definition.introMs)
      }
      if (definition.countdown !== 'skip') {
        check(countdownSeconds >= 5, 'short countdown')
        for (let beat = countdownSeconds; beat; beat--) {
          check(session.view().cue?.count === beat, 'missing countdown beat ' + beat)
          step(1000)
        }
      }
      check(!session.view().cue && session.view().now() === 0, 'countdown consumed play time')
      step(150)
      for (const seat of seats.values()) check(seat.frame, 'missing initial snapshot ' + seat.id)
      // Rejoin as both the Genie and a human. Transport reconnect alone
      // must not resume play before the new phone controller is ready.
      for (const seat of [...seats.values()].slice(0, 2)) {
        const before = seat.frame
        const frozen = session.view().now()
        seat.phone.clear()
        session.connections(new Set([...seats.keys()].filter((id) => id !== seat.id)))
        check(session.view().paused, 'disconnect did not pause')
        step(5000)
        check(session.view().now() === frozen, 'clock advanced during pause')
        seat.frame = undefined
        session.connections(new Set(seats.keys()))
        check(session.view().paused, 'resumed before controller setup')
        await Promise.resolve()
        check(!session.view().paused && seat.match?.setup === 'ready', 'controller did not rejoin')
        check(seat.frame && seat.delivery !== 'fast', 'missing reliable rejoin frame')
        const spectator = minigames[game].ready.spectator && seat.id === state.genie
        if ('epoch' in before && !spectator) check(seat.frame.epoch > before.epoch, 'stale input epoch')
        if ('tick' in before) check(seat.frame.tick === before.tick, 'simulation advanced during pause')
      }
      for (let i = 0; i < 1800 && !session.view().cue; i++) {
        for (const { id, bot, match } of seats.values())
          bot.tick(match.view, state.options, session.view().now(), (input) => session.input(id, input))
        step(100)
      }
      const result = session.view()
      check(result.cue?.kind === 'result', 'bots did not complete the round')
      check(result.phase === (showdowns[game] ? 'handoff' : 'wish'), 'wrong result phase')
      check(finishes === 1, 'expected one game result')
      const rewards = JSON.stringify(session.checkpoint())
      repeatResult()
      step(5000)
      check(session.view().cue?.kind === 'result', 'short victory screen')
      check(JSON.stringify(session.checkpoint()) === rewards, 'result settled twice')
      session.dispose()
      session.dispose()
      definition.start = start
      check(finishes === 1, 'game repeated finish during teardown')
      for (const { phone, root } of seats.values()) {
        phone.clear()
        check(!root.childElementCount, 'controller not cleared')
      }
      check(!screen.childElementCount && !frames.size, 'display or animation frame survived stop')
      check(
        [...signals].every((s) => s.aborted),
        'control listener survived stop',
      )
      signals.clear()
      results.push(game)
    }
    return results
  })
  assert.deepEqual(errors, [])
  console.log('Host and controller contracts passed for ' + results.join(', '))
} finally {
  await browser?.close()
  await server.close()
}
