// Capture only the public Ready tableau. Keep the guide usable from file://.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { format, resolveConfig } from 'prettier'
import { preview } from 'vite'

const file = 'studies/host.html'
const source = await readFile(file, 'utf8')
const server = await preview({
  base: '/big-orange-heads/',
  build: { outDir: 'release/pages' },
  preview: { host: '127.0.0.1', port: 0 },
})
try {
  const browser = await chromium.launch()
  try {
    // Reduced motion shows the sticker instead of running the race.
    const page = await browser.newPage({ reducedMotion: 'no-preference' })
    await page.clock.install()
    await page.goto(server.resolvedUrls.local[0] + '?demo=midgame')
    await page.frameLocator('iframe').locator('.ready-cta:enabled').waitFor()
    // Canvas pixels don't survive cloneNode. Save the opening pack alongside the offline study.
    const race = page.locator('.preview-screen .ar-broadcast')
    await race.waitFor()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 300)))
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('.preview-screen .ar-broadcast')
        return canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] === 255
      },
      undefined,
      { polling: 50 },
    )
    const still = await race.evaluate((canvas) => canvas.toDataURL('image/webp', 0.92))
    await writeFile('assets/sprites/host-preview.webp', Buffer.from(still.split(',')[1], 'base64'))
    const styles = await readFile('src/jumbotron.css', 'utf8')
    const { print, forum, perk } = await page.locator('.match .depth-scene').evaluate((scene, styles) => {
      const copy = scene.cloneNode(true)
      copy.removeAttribute('style')
      const poster = document.createElement('img')
      poster.setAttribute('src', '../assets/sprites/host-preview.webp')
      poster.alt = ''
      copy.querySelector('.preview-screen').replaceChildren(poster)
      for (const icon of copy.querySelectorAll('.scrap-human')) {
        const url = icon.style.getPropertyValue('--human-icon')
        if (url)
          icon.style.setProperty(
            '--human-icon',
            url.replace('/big-orange-heads/assets/sprites/art/', '../assets/sprites/art/'),
          )
      }
      // Local files cannot load external <use> references. Keep both faces in one
      // sprite so the return can reuse the front's paths and score by ID.
      // Allow eight units on each side for strokes that extend beyond the 480 × 360 face.
      const layers = []
      const css = new CSSStyleSheet()
      css.replaceSync(styles)
      const paint = Array.from(css.cssRules)
        .filter(
          (rule) => rule.selectorText && copy.querySelector(`.forum-face svg :is(${rule.selectorText})`),
        )
        .map((rule) => rule.cssText)
      for (const svg of copy.querySelectorAll('.forum-face > svg')) {
        const face = svg.closest('.return') ? 'return' : 'front'
        const id = face + '-' + svg.getAttribute('class')
        layers.push(`<g id="${id}">${svg.innerHTML}</g>`)
        svg.innerHTML = `<image href="../assets/sprites/host-forum.svg#${id}" x="-8" y="-8" width="496" height="376"/>`
      }
      const forum = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 496 376">
<style>
svg { font: 23px Impact, 'Arial Narrow', sans-serif; color: #fff9e9; fill: currentColor; text-anchor: middle; text-transform: uppercase }
svg:has(:target) > g:not(:target), svg:not(:has(:target)) > g[id^="return-"] { display: none }
${paint.join('\n')}
</style>
${layers.join('\n')}
</svg>
`
      const icon = copy.querySelector('.perk svg')
      const perk = icon.outerHTML.replace('currentColor', '#faefd9')
      icon.innerHTML = '<image href="../assets/sprites/host-perk.svg" width="24" height="24"/>'
      return { print: copy.outerHTML, forum, perk }
    }, styles)
    await writeFile('assets/sprites/host-forum.svg', forum)
    await writeFile('assets/sprites/host-perk.svg', perk + '\n')
    const area = /<!-- begin host print -->[\s\S]*?<!-- end host print -->/
    if (!area.test(source) || !print.includes('forum-face')) throw Error('Check host print and Ready scene')
    const updated = source.replace(
      area,
      () => '<!-- begin host print -->\n' + print + '\n<!-- end host print -->',
    )
    await writeFile(file, await format(updated, { ...(await resolveConfig(file)), filepath: file }))
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
