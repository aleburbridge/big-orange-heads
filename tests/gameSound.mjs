import { strict as assert } from 'node:assert'
import { globSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { modelGeometry } from '../scripts/genie-geometry.mjs'

// Cover phone and host effects outside the round music player. Decode in
// small batches so the test doesn't hold the entire library in memory.
async function checkClips(page) {
  const urls = globSync('assets/audio/**/*.webm')
    .map((file) => '/' + file.replaceAll('\\', '/'))
    .filter((url) => !url.startsWith('/assets/audio/music/') && !url.endsWith('/temple-run/running.webm'))
  urls.push(
    '/assets/audio/music/success.webm',
    '/assets/audio/music/invincibility.webm',
    '/assets/audio/music/sacred-springs.webm',
  )
  await page.evaluate(async (urls) => {
    const { decodeClip } = await import('/src/audio.ts')
    const ctx = new OfflineAudioContext(2, 1, 48000)
    async function check(url) {
      const clip = await decodeClip(ctx, url).catch((error) => {
        throw Error(url + ' failed to decode: ' + error)
      })
      for (let i = 0; i < clip.numberOfChannels; i++) {
        if (clip.getChannelData(i).some((sample) => Math.abs(sample) > 0.001)) return
      }
      throw Error(url + ' is silent')
    }
    for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(check))
  }, urls)
  console.log('Decoded ' + urls.length + ' additional audio clips')
}

// Discover music through the production catalog. No game, demo,
// room or controller runs. Offline rendering never reaches a physical speaker.
async function DO_NOT_DELETE_HUMAN_REQUESTED_GAME_SOUND() {
  const server = await createServer({
    configFile: false,
    plugins: [modelGeometry()],
    server: { host: '127.0.0.1', port: 0 },
  })
  let browser
  try {
    await server.listen()
    browser = process.argv.includes('--webkit')
      ? await webkit.launch()
      : await chromium.launch({ args: ['--mute-audio'] })
    const page = await browser.newPage()
    await page.route('**/sound-test', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
    await page.goto(new URL('sound-test', server.resolvedUrls.local[0]).href)
    await checkClips(page)
    const { ids, showdownIds } = await page.evaluate(async () => {
      const { minigames, showdownIds } = await import('/src/catalog.ts')
      return { ids: Object.keys(minigames), showdownIds }
    })
    for (const game of ids) {
      // Each offline context renders once. Reload to get a fresh host audio singleton.
      await page.reload()
      const levels = await page.evaluate(
        async ({ game, showdown }) => {
          const rate = 48000
          const ctx = new OfflineAudioContext(2, rate * 12, rate)
          window.AudioContext = function () {
            return ctx
          }
          const { gameMusic, createGameMusic } = await import('/src/gameMusic.ts')
          const state = { game, paused: false, phase: showdown ? 'showdownReady' : 'ready' }
          const ready = gameMusic(state, true)
          const player = createGameMusic(ready.name)
          const started = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error(game + ' did not start its music')), 15000)
            const start = AudioBufferSourceNode.prototype.start
            AudioBufferSourceNode.prototype.start = function (...args) {
              start.apply(this, args)
              clearTimeout(timer)
              resolve()
            }
          })
          player.setMode(ready.mode)
          await started
          const change = (at, cue, paused = false) =>
            ctx.suspend(at).then(() => {
              const phase = showdown ? 'showdown' : 'playing'
              player.setMode(gameMusic({ ...state, phase, cue, paused }, true).mode)
              return ctx.resume()
            })
          change(2, { kind: 'enter' })
          change(4)
          change(6, undefined, true)
          change(8)
          ctx.suspend(10).then(() => {
            player.dispose()
            return ctx.resume()
          })
          const output = await ctx.startRendering()
          return [0, 2, 4, 6, 8, 10].map((second) => {
            let power = 0
            for (let channel = 0; channel < output.numberOfChannels; channel++) {
              const samples = output.getChannelData(channel)
              // Exclude the crossfade so a fading previous mix cannot pass the check.
              for (let i = (second + 0.5) * rate; i < (second + 2) * rate; i++) power += samples[i] ** 2
            }
            return Math.sqrt(power / (1.5 * rate * output.numberOfChannels))
          })
        },
        { game, showdown: showdownIds.includes(game) },
      )
      for (const [i, stage] of ['Ready', 'entrance', 'play', 'pause', 'resume', 'cleanup'].entries()) {
        if (stage === 'pause' || stage === 'cleanup')
          assert.ok(levels[i] < 0.00001, game + ' kept playing during ' + stage)
        else assert.ok(levels[i] > 0.001, game + ' has silent music during ' + stage)
      }
    }
    console.log('DO_NOT_DELETE_HUMAN_REQUESTED_GAME_SOUND passed for ' + ids.length + ' soundtracks')
  } finally {
    await browser?.close()
    await server.close()
  }
}

await DO_NOT_DELETE_HUMAN_REQUESTED_GAME_SOUND()
