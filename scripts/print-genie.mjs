// Render the small game pieces and the offline studies from the live meshes.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/studio', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto(server.resolvedUrls.local[0] + 'studio')
  const images = await page.evaluate(async () => {
    const { masks, defaultMask } = await import('/src/genie/selection.ts')
    const { paint, paintProp, loadMask } = await import('/src/genie/render.ts')
    const { props } = await import('/src/genie/props.ts')
    const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })
    const face = canvas(900, 1060)
    const render = (prop) => {
      const { width, height } = props[prop]
      const c = canvas(width, height)
      paintProp(c.getContext('2d'), 'opal', 0, prop)
      return c
    }

    const palm = render('palm')
    const hand = canvas(palm.width, palm.height)
    const offer = hand.getContext('2d')
    offer.setTransform(-1, 0, 0, 1, hand.width, 0)
    offer.drawImage(palm, 0, 0)

    const prisms = canvas(780, 688)
    prisms.getContext('2d').drawImage(render('prisms'), 128, 321, 242, 242)
    const art = { hand, palm, prisms, point: render('point'), lamp: render('lamp') }
    const horse = new Image()
    horse.src = '/art/horse.webp'
    await horse.decode()
    for (const id of Object.keys(masks)) {
      const model = await loadMask(id)
      paint(face.getContext('2d'), 'opal', 0, false, model, id)
      const w = id === defaultMask ? 640 : 900
      const genie = canvas(w / 2, 450)
      genie.getContext('2d').drawImage(face, (900 - w) / 2, 80, w, 900, 0, 0, w / 2, 450)
      if (id === 'drama') {
        const sad = canvas(450, 450)
        paint(face.getContext('2d'), 'opal', 4, false, model, id, 'tragedy')
        sad.getContext('2d').drawImage(face, 0, 80, 900, 900, 0, 0, 450, 450)
        art['masks/drama/tragedy'] = sad
      }
      const boxer = canvas(420, 435)
      const guard = boxer.getContext('2d')
      guard.drawImage(genie, 210 - w * 0.186, 2, w * 0.372, 335)
      const glove = render('glove')
      for (const side of [-1, 1]) {
        guard.setTransform(-side, 0, 0, 1, 210 + side * 114, 310)
        guard.rotate(-0.21)
        guard.drawImage(glove, -87, -106, 174, 212)
      }

      // Retain the wings, saddle and running horse around the original rider.
      const genieHorse = canvas(456, 270)
      const rider = genieHorse.getContext('2d')
      rider.save()
      rider.clip(new Path2D('M0 0 H172 L176 80 185 109 210 133 240 138 275 118 289 90 291 0 H456 V270 H0 Z'))
      rider.drawImage(horse, 0, 0)
      rider.restore()
      rider.translate(231, 83)
      rider.rotate(0.12)
      paint(face.getContext('2d'), 'opal', 1, false, model, id)
      rider.drawImage(face, -83, -98, 166, 196)

      const path = id === defaultMask ? '' : 'masks/' + id + '/'
      for (const [pose, c] of Object.entries({ genie, genieHorse, boxer })) art[path + pose] = c
    }
    return Object.entries(art).map(([name, c]) => [name, c.toDataURL('image/webp', 0.96)])
  })
  for (const [name, data] of images) {
    await mkdir('public/art/' + name.slice(0, name.lastIndexOf('/') + 1), { recursive: true })
    await writeFile('public/art/' + name + '.webp', Buffer.from(data.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
  await server.close()
}
