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
    const render = (prop, id) => {
      const { width, height } = props[prop]
      const c = canvas(width, height)
      paintProp(c.getContext('2d'), 'opal', 0, prop, id)
      return c
    }

    const palm = render('palm', defaultMask)
    function offer(id) {
      const hand = canvas(palm.width, palm.height)
      const ctx = hand.getContext('2d')
      ctx.setTransform(-1, 0, 0, 1, hand.width, 0)
      ctx.drawImage(id === defaultMask ? palm : render('palm', id), 0, 0)
      return hand
    }

    const { paintPlume } = await import('/src/genie/smoke.ts')
    const plume = canvas(468, 468)
    paintPlume(plume.getContext('2d'), 0)
    const smoke = canvas(780, 688)
    smoke.getContext('2d').drawImage(plume, 16, 110)
    const art = { palm, smoke, lamp: render('lamp') }
    async function clipping(src) {
      const img = new Image()
      img.src = src
      await img.decode()
      return img
    }
    const [horse, slice, eye, grin] = await Promise.all(
      ['horse', 'slice', 'eye', 'grin'].map((name) => clipping('/art/' + name + '.webp')),
    )
    // The original fingers cover the stem. Seat the bowl on the exposed
    // half of the foot, reflected across its center, and balance it on the palm.
    const scan = await clipping('/assets/spill/glass.png')
    function serve(hand) {
      const piece = canvas(460, 510)
      const ctx = piece.getContext('2d')
      ctx.save()
      ctx.translate(4, 339)
      ctx.rotate(-0.4)
      ctx.drawImage(hand, 0, 0, 418, 233)
      ctx.restore()
      ctx.globalCompositeOperation = 'destination-over'
      ctx.translate(187, 30)
      ctx.scale(3, 3)
      function cut(path, dy) {
        ctx.save()
        ctx.translate(-36, dy)
        ctx.clip(new Path2D(path))
        ctx.drawImage(scan, 0, 0)
        ctx.restore()
      }
      cut('M13 21 Q15 14 36 15 Q55 15 57 21 L44 93 Q42 98 37 98 Q31 98 29 93Z', -15)
      for (const side of [1, -1]) {
        ctx.save()
        ctx.scale(side, 1)
        cut('M35.9 141 L42 141 Q46 148 59 152 L59 155 H35.9Z', -60)
        ctx.restore()
      }
      return piece
    }

    function boxer(face, width, id) {
      const glove = render('glove', id)
      const piece = canvas(420, 435)
      const guard = piece.getContext('2d')
      guard.drawImage(face, (420 - width) / 2, 2, width, 335)
      for (const side of [-1, 1]) {
        guard.setTransform(-side, 0, 0, 1, 210 + side * 114, 310)
        guard.rotate(-0.21)
        guard.drawImage(glove, -87, -106, 174, 212)
      }
      return piece
    }
    // The human team uses the same slice as the phone header.
    const human = canvas(335, 335)
    const paper = human.getContext('2d')
    paper.drawImage(slice, 0, 0, 335, 335)
    for (const side of [-1, 1]) {
      paper.setTransform(side, 0, 0, 1, 168 + side * 66, 125)
      paper.rotate(0.13 * side)
      paper.drawImage(eye, -55, -32, 110, 64)
    }
    paper.resetTransform()
    paper.drawImage(grin, 93, 179, 149, 69)
    art.humanBoxer = boxer(human, 335)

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
      const hand = offer(id)
      for (const [pose, c] of Object.entries({
        genie,
        genieHorse,
        boxer: boxer(genie, w * 0.372, id),
        hand,
        glass: serve(hand),
        point: render('point', id),
      }))
        art[path + pose] = c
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
