import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { relative } from 'node:path'
import { build } from 'vite'
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    assets: { type: 'boolean' },
    isolate: { type: 'boolean' },
    shots: { type: 'boolean' },
    ref: { type: 'string' },
  },
})
const run = positionals[0] ?? 'run'
if (!/^[a-z0-9_-]+$/i.test(run)) throw Error('Use a simple run name')
const details = values.assets || values.isolate
const dest = 'test-results/temple/' + run
const rate = Number(process.env.THROTTLE ?? 1)
if (!Number.isFinite(rate) || rate < 1) throw Error('Invalid CPU throttle')
await mkdir(dest, { recursive: true })
// Profile separately. Canvas interception and CPU sampling affect timings.
async function inspect(page, dev, role) {
  await dev.send('Profiler.enable')
  await dev.send('Profiler.setSamplingInterval', { interval: 250 })
  await dev.send('Profiler.start')
  await page.evaluate(() => window.replay.run())
  const { profile } = await dev.send('Profiler.stop')
  const names = {}
  for (const { callFrame, hitCount } of profile.nodes) {
    const key = callFrame.functionName || '(anonymous)'
    names[key] = (names[key] ?? 0) + hitCount
  }
  console.table(
    Object.entries(names)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15),
  )
  await writeFile(dest + '/' + role + '.cpuprofile', JSON.stringify(profile))
  const assets = await page.evaluate(async () => {
    const seen = new WeakMap()
    const rows = {}
    function source(image) {
      const known = seen.get(image)
      if (known) return known
      const { width, height } = image
      const size = width + '×' + height
      const name =
        window.replay.labels.get(image) ||
        (image.src
          ? image.src.split('/').pop().slice(-40)
          : ({
              '192×16': 'orb strip',
              '272×272': 'hurt cells',
              '192×192': 'block scratch',
              '160×285': 'host scenery',
              '240×427': 'phone scenery',
            }[size] ?? 'canvas ' + size))
      const row = (rows[name] ??= { name, KiB: 0, draws: 0, drawMs: 0, writes: 0, writeMs: 0 })
      row.KiB += (width * height) / 256
      seen.set(image, row)
      return row
    }
    window.replay.observe = source
    const proto = CanvasRenderingContext2D.prototype
    const { drawImage, putImageData } = proto
    proto.drawImage = function (image, ...args) {
      const row = source(image)
      const start = performance.now()
      drawImage.call(this, image, ...args)
      row.drawMs += performance.now() - start
      row.draws++
    }
    proto.putImageData = function (...args) {
      const row = source(this.canvas)
      const start = performance.now()
      putImageData.apply(this, args)
      row.writeMs += performance.now() - start
      row.writes++
    }
    try {
      await window.replay.run()
    } finally {
      delete window.replay.observe
      Object.assign(proto, { drawImage, putImageData })
    }
    return Object.values(rows).sort((a, b) => b.drawMs + b.writeMs - a.drawMs - a.writeMs)
  })
  console.table(assets.slice(0, 14))
  await writeFile(dest + '/' + role + '-assets.json', JSON.stringify(assets, null, 2))
}

// Instrument only the diagnostic build. Wrap the actual texture factories
// so inline images, packed bitmaps and canvases all have useful names.
function labelMaterials(factory) {
  return (...args) => {
    const result = factory(...args)
    for (const [key, source] of Object.entries(result)) {
      if (typeof source !== 'function') window.replay.labels.set(source, key)
      else
        result[key] = (...args) => {
          const image = source(...args)
          window.replay.labels.set(image, key)
          return image
        }
    }
    return result
  }
}

function traceTerrain(factory) {
  return (...args) => {
    const t = factory(...args)
    for (const key of ['rect', 'span', 'column']) {
      const draw = t[key]
      t[key] = (source, ...args) => {
        if (window.replay.skip?.(source)) return
        const row = window.replay.observe?.(source)
        if (!row) return draw(source, ...args)
        const start = performance.now()
        draw(source, ...args)
        row.drawMs += performance.now() - start
        row.draws++
      }
    }
    return t
  }
}

const ref =
  values.ref &&
  execFileSync('git', ['rev-parse', '--verify', '--end-of-options', values.ref + '^{commit}'], {
    encoding: 'utf8',
  }).trim()
async function bundle(instrument = false) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'temple-replay',
        enforce: 'pre',
        load(id) {
          const path = relative(process.cwd(), id)
          if (ref && /^src\/arcade\/temple\/\w+\.ts$/.test(path))
            return execFileSync('git', ['show', ref + ':' + path], { encoding: 'utf8' })
        },
        async resolveId(name, importer) {
          if (!instrument || !importer?.endsWith('/temple/world.ts')) return
          const key = name === './worldTextures' ? 'materials' : name === './terrain' ? 'terrain' : null
          if (!key) return
          const file = await this.resolve(name, importer, { skipSelf: true })
          return '\0trace:' + key + ':' + file.id
        },
      },
      {
        name: 'temple-hooks',
        load(id) {
          if (!id.startsWith('\0trace:')) return
          const [, key, path] = id.split(':')
          const source = JSON.stringify(path)
          const wrap = key === 'materials' ? labelMaterials : traceTerrain
          return `import {${key} as original} from ${source}
                export * from ${source}
                export const ${key}=(${wrap})(original)`
        },
      },
    ],
    build: { minify: !instrument, write: false, lib: { entry: 'tests/templeReplay.ts', formats: ['es'] } },
  })
  return (Array.isArray(result) ? result[0] : result).output[0].code
}
const script = await bundle()
const diagnostic = details && (await bundle(true))
for (const role of ['phone', 'host']) {
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-accelerated-2d-canvas'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1700, height: 880 } })
    page.on('pageerror', (e) => console.error(e))
    let source = script
    await page.route('http://temple.test/**', (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/temple/cat-poses.webp')
        return route.fulfill({ path: 'public/temple/cat-poses.webp' })
      if (url.pathname === '/race.js') return route.fulfill({ body: source, contentType: 'text/javascript' })
      return route.fulfill({
        body: '<body><script type="module" src="/race.js"></script>',
        contentType: 'text/html',
      })
    })
    await page.goto('http://temple.test/' + role)
    const session = await browser.newBrowserCDPSession()
    const dev = await page.context().newCDPSession(page)
    await dev.send('Emulation.setCPUThrottlingRate', { rate })
    await page.evaluate(() => window.replay.warm())
    const processes = async () => (await session.send('SystemInfo.getProcessInfo')).processInfo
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
    const interval = setInterval(() => samples.push(rss()), 250)
    const start = performance.now()
    const { times, elapsed } = await page
      .evaluate(() => window.replay.run())
      .finally(() => clearInterval(interval))
    const after = await processes()
    const wall = performance.now() - start
    const cpu =
      after.reduce((n, p) => n + p.cpuTime - (before.find((b) => p.id === b.id)?.cpuTime ?? p.cpuTime), 0) *
      1000
    const { usedSize } = await dev.send('Runtime.getHeapUsage')
    times.sort((a, b) => a - b)
    const stats = {
      role,
      ref: ref ?? 'working tree',
      chromium: browser.version(),
      rate,
      frames: times.length,
      elapsed,
      cpuPercent: (100 * cpu) / wall,
      cpuMsPerFrame: cpu / times.length,
      rssMiB: samples.reduce((a, b) => a + b) / samples.length,
      peakMiB: Math.max(...samples),
      heapMiB: usedSize / 2 ** 20,
      meanMs: times.reduce((a, b) => a + b) / times.length,
      p95Ms: times[Math.floor(times.length * 0.95)],
    }
    console.log(stats)
    await writeFile(dest + '/' + role + '.json', JSON.stringify({ stats, times, samples }, null, 2))
    if (details) {
      source = diagnostic
      await page.reload()
      await page.evaluate(() => window.replay.warm())
      await page.evaluate(() => window.replay.identify())
    }
    if (values.assets) {
      await inspect(page, dev, role)
    }
    if (values.isolate) {
      const results = await page.evaluate(async () => {
        const proto = CanvasRenderingContext2D.prototype
        const { drawImage } = proto
        const totals = {}
        // Canvas defers work until composition. Omit one texture at a time
        // and time the whole scene, including its final copy to each panel.
        for (const skip of [
          'none',
          'deck',
          'river',
          'wall',
          'brick',
          'bloom',
          'all strips',
          'none (repeat)',
        ]) {
          window.replay.skip = (image) => {
            const name = window.replay.labels.get(image)
            return skip === name || (skip === 'all strips' && ['deck', 'river', 'wall'].includes(name))
          }
          proto.drawImage = function (image, ...args) {
            if (window.replay.skip(image)) return
            drawImage.call(this, image, ...args)
          }
          const start = performance.now()
          const count = window.replay.count / 3
          for (let i = 0; i < count; i++) window.replay.paint(i * 3)
          totals[skip] = (performance.now() - start) / count
          await new Promise(requestAnimationFrame)
        }
        delete window.replay.skip
        proto.drawImage = drawImage
        return totals
      })
      console.table(results)
      await writeFile(dest + '/' + role + '-isolate.json', JSON.stringify(results, null, 2))
    }
    if (values.shots) {
      const shots = await page.evaluate(() => window.replay.shots)
      for (let i = 0; i < shots; i++) {
        const png = await page.evaluate((i) => window.replay.shot(i), i)
        await writeFile(dest + '/' + role + '-' + i + '.png', Buffer.from(png.split(',')[1], 'base64'))
      }
    }
  } finally {
    await browser.close()
  }
}
