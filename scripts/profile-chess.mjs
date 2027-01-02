import { chromium } from 'playwright'
import { build } from 'vite'
import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'
import { parseArgs } from 'node:util'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ref: { type: 'string' },
    assets: { type: 'boolean' },
    isolate: { type: 'boolean' },
    flat: { type: 'boolean' },
    unfiltered: { type: 'boolean' },
  },
})
const run = positionals[0] ?? 'run'
if (!/^[a-z0-9_-]+$/i.test(run)) throw Error('Use a simple run name')
const ref =
  values.ref &&
  execFileSync('git', ['rev-parse', '--verify', '--end-of-options', values.ref + '^{commit}'], {
    encoding: 'utf8',
  }).trim()
const dest = 'test-results/chess/' + run
await mkdir(dest, { recursive: true })
const [{ output }] = await build({
  configFile: false,
  plugins: [
    {
      name: 'chess-baseline',
      enforce: 'pre',
      load(id) {
        const path = relative(process.cwd(), id)
        if (ref && /^src\/arcade\/chess(Models)?\.(ts|css)$/.test(path))
          return execFileSync('git', ['show', ref + ':' + path], { encoding: 'utf8' })
      },
    },
  ],
  logLevel: 'error',
  build: { write: false, lib: { entry: 'tests/chessReplay.js', formats: ['es'] } },
})
for (const role of ['phone', 'host']) {
  const browser = await chromium.launch({ args: ['--disable-gpu', '--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage(
      role === 'phone'
        ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }
        : { viewport: { width: 1920, height: 1080 } },
    )
    page.on('pageerror', console.error)
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname
      if (path.startsWith('/assets/')) return route.fulfill({ path: path.slice(1) })
      if (path === '/game.js') return route.fulfill({ body: output[0].code, contentType: 'text/javascript' })
      if (path === '/game.css')
        return route.fulfill({
          body: output.find((f) => f.fileName.endsWith('.css')).source,
          contentType: 'text/css',
        })
      return route.fulfill({
        body: '<link rel="stylesheet" href="/game.css"><body><script type="module" src="/game.js"></script>',
        contentType: 'text/html',
      })
    })
    await page.goto('http://chess.test/' + role)
    if (values.flat)
      await page.addStyleTag({ content: '.ar .ar-square:not(.ar-last,.ar-source){background-image:none}' })
    if (values.unfiltered) await page.addStyleTag({ content: '.ar-model::before{filter:none}' })
    const session = await browser.newBrowserCDPSession()
    const dev = await page.context().newCDPSession(page)
    const rate = Number(process.env.THROTTLE || 1)
    if (!Number.isFinite(rate) || rate < 1) throw Error('Invalid CPU throttle')
    await dev.send('Emulation.setCPUThrottlingRate', { rate })
    const processes = async () => (await session.send('SystemInfo.getProcessInfo')).processInfo
    async function measure(action) {
      const before = await processes()
      const pid = before
        .filter((p) => p.type === 'renderer')
        .map((p) => p.id)
        .join(',')
      const rss = () =>
        execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' })
          .trim()
          .split(/\s+/)
          .reduce((n, v) => n + Number(v), 0) / 1024
      const samples = [rss()]
      const interval = setInterval(() => samples.push(rss()), 100)
      const start = performance.now()
      const times = await action().finally(() => clearInterval(interval))
      const wall = performance.now() - start
      const after = await processes()
      const cpuMs =
        after.reduce((n, p) => n + p.cpuTime - (before.find((b) => p.id === b.id)?.cpuTime ?? p.cpuTime), 0) *
        1000
      samples.push(rss())
      const { usedSize } = await dev.send('Runtime.getHeapUsage')
      times?.sort((a, b) => a - b)
      return {
        wall,
        cpuMs,
        cpuPercent: (100 * cpuMs) / wall,
        rssMiB: samples.reduce((n, v) => n + v, 0) / samples.length,
        peakMiB: Math.max(...samples),
        heapMiB: usedSize / 2 ** 20,
        frames: times?.length,
        p95: times?.[Math.floor(times.length * 0.95)],
      }
    }
    // Only collect diagnostic profiles on a separate navigation after timing.
    const startup = await measure(async () => {
      await page.evaluate(() => window.start())
      await page.waitForFunction(() => document.querySelectorAll('.ar-model').length === 60)
      await page.evaluate(() =>
        document.fonts.ready.then(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        ),
      )
    })
    await page.waitForTimeout(600)
    const play = await measure(() => page.evaluate(() => window.run()))
    const result = {
      role,
      flat: values.flat,
      unfiltered: values.unfiltered,
      ref,
      chromium: browser.version(),
      rate,
      startup,
      play,
    }
    console.log(result)
    await writeFile(dest + '/' + role + '.json', JSON.stringify(result, null, 2))
    for (const turn of [0, 13, 30]) {
      await page.evaluate((turn) => {
        for (const a of document.getAnimations()) {
          if (a.animationName === 'ar-turn') {
            a.pause()
            a.currentTime = turn * 100 + 50 - a.effect.getTiming().delay
          } else if (a.animationName === 'ar-slide') a.finish()
        }
      }, turn)
      await page.locator('.ar-board').screenshot({ path: dest + '/' + role + '-' + turn + '.png' })
    }
    if (values.assets || values.isolate) await inspect(page, dev, role, measure)
  } finally {
    await browser.close()
  }
}
async function inspect(page, dev, role, measure) {
  await page.reload()
  await page.evaluate(() => {
    const stats = (window.strips = [])
    const proto = HTMLCanvasElement.prototype
    const encode = proto.toBlob
    let draws = 0,
      triangles = 0,
      start = 0
    const gl = WebGL2RenderingContext.prototype
    for (const key of ['drawElements', 'drawArrays']) {
      const draw = gl[key]
      gl[key] = function (...args) {
        if (!draws) start = performance.now()
        draws++
        triangles += args[key === 'drawElements' ? 1 : 2] / 3
        return draw.apply(this, args)
      }
    }
    proto.toBlob = function (done, ...args) {
      const paint = performance.now()
      encode.call(
        this,
        (blob) => {
          stats.push({
            draws,
            triangles,
            submit: paint - start,
            encodeAndWait: performance.now() - paint,
            encoded: blob.size,
            rgba: this.width * this.height * 4,
          })
          draws = triangles = 0
          done(blob)
        },
        ...args,
      )
    }
  })
  await dev.send('Profiler.enable')
  await dev.send('Profiler.start')
  await page.evaluate(() => window.start())
  await page.waitForFunction(() => document.querySelectorAll('.ar-model').length === 60)
  const { profile } = await dev.send('Profiler.stop')
  await writeFile(dest + '/' + role + '.cpuprofile', JSON.stringify(profile))
  const assets = await page.evaluate(async () => {
    const rows = new Map()
    for (const el of document.querySelectorAll('.ar-model,.ar-square')) {
      const piece = el.classList.contains('ar-model')
      const bg = getComputedStyle(el, piece ? '::before' : null).backgroundImage
      if (!bg.startsWith('url(')) continue
      const url = bg.slice(5, -2)
      if (!rows.has(url)) {
        const img = new Image()
        img.src = url
        await img.decode()
        rows.set(url, {
          asset: piece ? el.parentElement.ariaLabel.split(' ').slice(1).join(' ') : 'board',
          count: 0,
          rotating: 0,
          rgba: img.naturalWidth * img.naturalHeight * 4,
        })
      }
      const row = rows.get(url)
      row.count++
      if (el.classList.contains('ar-turning')) row.rotating++
    }
    return { images: [...rows.values()], strips: window.strips }
  })
  // The old loader walks the GLB scene in order, skipping the unused black king.
  if (assets.strips.length) {
    const glb = await readFile('assets/models/chess/chess_models.glb')
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
    const names = json.scenes[json.scene].nodes.map((i) => json.nodes[i].name).filter((name) => name !== 'k')
    assets.strips.forEach((row, i) => (row.model = names[i]))
  }
  console.table(assets.images)
  console.table(assets.strips)
  const isolated = {}
  if (values.isolate)
    for (const [label, css] of Object.entries({
      control: '',
      shadow: '.ar-model::before{filter:none}',
      rotation: '.ar-model.ar-turning::before{animation:none}',
      rings: '.ar-cooling .ar-piece::after{display:none}',
      pieces: '.ar-model::before{display:none}',
      board: '.ar-square{background-image:none!important}',
      repeat: '',
    })) {
      await page.evaluate(() => {
        window.stopGame()
        window.start()
      })
      const style = await page.addStyleTag({ content: css || '/* control */' })
      await page.waitForTimeout(400)
      isolated[label] = await measure(() => page.evaluate(() => window.run()))
      console.log(role, label, isolated[label].cpuPercent, isolated[label].rssMiB)
      await style.evaluate((el) => el.remove())
    }
  await writeFile(dest + '/' + role + '-assets.json', JSON.stringify({ ...assets, isolated }, null, 2))
}
