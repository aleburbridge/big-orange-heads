import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { relative } from 'node:path'
import { build } from 'vite'
import { modelGeometry } from './genie-geometry.mjs'
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    assets: { type: 'boolean' },
    isolate: { type: 'boolean' },
    passes: { type: 'boolean' },
    shots: { type: 'boolean' },
    compare: { type: 'string' },
    ref: { type: 'string' },
  },
})
const run = positionals[0] ?? 'run'
for (const name of [run, values.compare]) {
  if (name !== undefined && !/^[a-z0-9_-]+$/i.test(name)) throw Error('Use a simple run name')
}
if (values.compare?.toLowerCase() === run.toLowerCase())
  throw Error('Choose a different run name for the comparison')
const details = values.assets || values.isolate
const dest = 'test-results/temple/' + run
const rate = Number(process.env.THROTTLE ?? 1)
if (!Number.isFinite(rate) || rate < 1) throw Error('Invalid CPU throttle')
await mkdir(dest, { recursive: true })

// Compare the actual output of the uninstrumented builds, including the
// entrance, respawn, ending and reduced-motion poses outside the timed race.
async function capture(page, role) {
  const shots = await page.evaluate(() => window.replay.shots)
  const errors = []
  for (let i = 0; i < shots; i++) {
    const file = '/' + role + '-' + i + '.png'
    const png = await page.evaluate((i) => window.replay.shot(i), i)
    if (values.compare) {
      const original = await readFile('test-results/temple/' + values.compare + file, 'base64')
      const error = await page.evaluate(
        async ([a, b]) => {
          async function pixels(url) {
            const image = new Image()
            image.src = url
            await image.decode()
            const { width, height } = image
            const c = new OffscreenCanvas(width, height).getContext('2d')
            c.drawImage(image, 0, 0)
            return c.getImageData(0, 0, width, height)
          }
          const before = await pixels(a)
          const after = await pixels(b)
          if (before.width !== after.width || before.height !== after.height)
            throw Error('Frame size changed')
          let sum = 0,
            max = 0
          for (let j = 0; j < before.data.length; j++) {
            if (j % 4 === 3) continue
            const delta = Math.abs(before.data[j] - after.data[j])
            sum += delta
            max = Math.max(delta, max)
          }
          return { mean: sum / (before.width * before.height * 3), max }
        },
        ['data:image/png;base64,' + original, png],
      )
      errors.push(error)
    }
    await writeFile(dest + file, Buffer.from(png.split(',')[1], 'base64'))
  }
  if (errors.length) {
    const max = Math.max(...errors.map((e) => e.max))
    const mean = errors.reduce((a, b) => a + b.mean, 0) / errors.length
    console.log(role, 'absolute RGB error', { mean, max, frame: errors.findIndex((e) => e.max === max) })
    await writeFile(
      dest + '/' + role + '-comparison.json',
      JSON.stringify({ before: values.compare, mean, max, errors }, null, 2),
    )
  }
}

// Profile separately. Canvas interception and CPU sampling affect timings.
async function inspect(page, dev, role) {
  await dev.send('Profiler.enable')
  await dev.send('Profiler.setSamplingInterval', { interval: 250 })
  await dev.send('Profiler.start')
  await page.evaluate(() => window.replay.run())
  const { profile } = await dev.send('Profiler.stop')
  const names = {}
  const callers = {}
  const byId = new Map(profile.nodes.map((node) => [node.id, node]))
  for (const { callFrame, hitCount, children } of profile.nodes) {
    const key = callFrame.functionName || '(anonymous)'
    names[key] = (names[key] ?? 0) + hitCount
    for (const id of children ?? []) {
      const child = byId.get(id)
      if (child.callFrame.functionName === 'drawImage') callers[key] = (callers[key] ?? 0) + child.hitCount
    }
  }
  console.table(
    Object.entries(names)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15),
  )
  console.log('CPU samples in drawImage by caller')
  console.table(callers)
  await writeFile(dest + '/' + role + '.cpuprofile', JSON.stringify(profile))
  const assets = await page.evaluate(async () => {
    const seen = new WeakMap()
    const rows = {}
    function source(image, layer = 'tint') {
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
              '216×216': 'runner shadow',
              '123×123': 'host fog',
              '184×184': 'phone fog',
              '160×285': 'host ' + layer,
              '240×427': 'phone ' + layer,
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
      // The ghost and tint surfaces have the same dimensions. Only
      // ghosts are composited with a reduced context alpha.
      const row = source(image, this.globalAlpha === 1 ? 'tint' : 'ghosts')
      const start = performance.now()
      drawImage.call(this, image, ...args)
      row.drawMs += performance.now() - start
      row.draws++
    }
    proto.putImageData = function (...args) {
      const row = source(this.canvas, 'scenery')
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
  console.log('Largest sources by estimated decoded size')
  console.table(assets.toSorted((a, b) => b.KiB - a.KiB).slice(0, 5))
  console.log('Most expensive draws and uploads')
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

// Guard whole passes in their own minified build, without instrumenting
// individual canvas calls. The block-only trial keeps post lights and shadows.
const passes = {
  blocks: ['world', 'drawBlock('],
  posts: ['world', 'post(sign *'],
  cavern: ['world', 'const dx = sign * wall - eye', 'return'],
  road: ['world', 'if (y0 >= height) return', 'return'],
  streams: ['world', 'drawStream(view,'],
  atmosphere: ['world', 'atmosphere(view)'],
  'actors/HUD': ['draw', 'treasure(c, project,', 'return'],
}
function guardPasses(code, id) {
  // Older --ref revisions have no rivals on the track.
  if (id.endsWith('/temple/draw.ts') && code.includes('ghostLayers'))
    passes.ghosts = ['draw', 'ghosts(c, course, project, view, reduced, small)']
  for (const [name, [file, anchor, action]] of Object.entries(passes)) {
    if (!id.endsWith('/temple/' + file + '.ts')) continue
    if (!code.includes(anchor) || code.indexOf(anchor) !== code.lastIndexOf(anchor))
      throw Error('Expected one Temple pass hook for ' + name)
    // Keep the initial cavern clear so reused buffers never contain old scenery.
    const check = action
      ? `if (window.replay.omit === '${name}') return; `
      : `if (window.replay.omit !== '${name}') `
    code = code.replace(anchor, check + anchor)
  }
  return code
}

function cpuMs(before, after) {
  return (
    after.reduce((n, p) => n + p.cpuTime - (before.find((b) => p.id === b.id)?.cpuTime ?? p.cpuTime), 0) *
    1000
  )
}

const ref =
  values.ref &&
  execFileSync('git', ['rev-parse', '--verify', '--end-of-options', values.ref + '^{commit}'], {
    encoding: 'utf8',
  }).trim()
async function bundle(instrument = false, guard = false) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      modelGeometry(),
      {
        name: 'temple-replay',
        enforce: 'pre',
        transform: guard ? guardPasses : undefined,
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
const passScript = values.passes && (await bundle(false, true))
for (const role of ['phone', 'host']) {
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-accelerated-2d-canvas'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1700, height: 880 } })
    page.on('pageerror', (e) => console.error(e))
    let source = script
    await page.route('http://temple.test/**', (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/assets/sprites/temple/cat-poses.webp')
        return route.fulfill({ path: 'assets/sprites/temple/cat-poses.webp' })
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
    const cpu = cpuMs(before, after)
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
      overBudget: times.filter((t) => t > 1000 / (role === 'phone' ? 60 : 30)).length,
    }
    console.log(stats)
    await writeFile(dest + '/' + role + '.json', JSON.stringify({ stats, times, samples }, null, 2))
    if (values.shots || values.compare) await capture(page, role)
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
    if (values.passes) {
      source = passScript
      await page.reload()
      await page.evaluate(() => window.replay.warm())
      const results = {}
      // Repeat the exact same replay at normal cadence. Bracket the trials
      // with full-scene controls to expose warm-up and system load changes.
      for (const omit of ['none', ...Object.keys(passes), 'none (repeat)']) {
        const before = await processes()
        const { times } = await page.evaluate((omit) => {
          window.replay.omit = omit
          return window.replay.run()
        }, omit)
        results[omit] = {
          cpuMsPerFrame: cpuMs(before, await processes()) / times.length,
          meanMs: times.reduce((a, b) => a + b) / times.length,
        }
      }
      console.table(results)
      await writeFile(dest + '/' + role + '-passes.json', JSON.stringify(results, null, 2))
    }
  } finally {
    await browser.close()
  }
}
