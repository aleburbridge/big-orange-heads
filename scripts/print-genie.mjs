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
    const [print, horse, surround, saturn] = await Promise.all([
      clipping('/assets/portraits/steeplechase.png'),
      clipping('/assets/portraits/horse.png'),
      clipping('/assets/portraits/surround.webp'),
      clipping('/art/saturn.webp'),
    ])
    // Clip the supplied print at its original resolution, leaving the lettering outside.
    const human = canvas(384, 384)
    const paper = human.getContext('2d')
    paper.translate(-68, -18)
    paper.clip(
      new Path2D(
        'M108 149 Q106 93 119 57 L127 49 145 51 191 31 Q223 16 260 26 Q287 17 317 30 L377 52 393 61 403 79 411 130 410 150 Q426 137 429 164 L425 207 412 249 399 269 389 273 370 327 326 377 288 397 258 400 227 391 193 371 163 342 138 279 126 273 112 251 98 206 92 177 Q92 155 108 149Z',
      ),
    )
    paper.drawImage(print, 0, 0)
    art.human = human

    art.horse = canvas(456, 270)
    const jockey = art.horse.getContext('2d')
    jockey.drawImage(horse, 0, 0)
    jockey.drawImage(human, 156, 4, 152, 152)

    art.oracle = canvas(780, 688)
    const oracle = art.oracle.getContext('2d')
    oracle.drawImage(surround, 0, 0)
    oracle.drawImage(human, 196, 82, 388, 388)
    // The separate blinking eye sits on Saturn above the face.
    oracle.translate(390, 84)
    oracle.scale(-1, 1)
    oracle.drawImage(saturn, -210, -80)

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

    const knight = await clipping('/assets/chess/knight.png')
    // Keep the white piece legible on the light squares of both boards.
    art.knight = canvas(320, 320)
    const board = art.knight.getContext('2d')
    board.shadowColor = '#2a182cd9'
    board.shadowBlur = 10
    board.shadowOffsetY = 4
    board.drawImage(knight, 10, 8, 300, 300)

    const objects = await clipping('/thing/objects.webp')
    // Object 21 is the yellow keycard in the arena's pickup sheet.
    const card = canvas(37, 48)
    card.getContext('2d').drawImage(objects, -249, -696)

    const photo = await clipping('/assets/portraits/stetson.jpg')
    const stetson = canvas(photo.width, photo.height)
    const brim = stetson.getContext('2d')
    brim.clip(
      new Path2D(
        'M19 184 C19 98 89 39 173 18 C285 -11 397 35 435 122 C476 232 412 323 306 360 C200 394 88 359 47 285 Q18 234 19 184Z',
      ),
    )
    // Warm the felt and darken the satin lining against the pale chart.
    brim.filter = 'grayscale(1) sepia(1) saturate(1.4) brightness(.8) contrast(1.27)'
    brim.drawImage(photo, 0, 0)

    function wave(id) {
      const grip = render('pinch', id)
      const piece = canvas(420, 420)
      const ctx = piece.getContext('2d')
      // Hold the outside edge, showing the inside of the hat to the viewer.
      ctx.translate(121, 188)
      ctx.rotate(0.22)
      ctx.scale(0.59, -0.59)
      ctx.translate(-150, -302)
      ctx.drawImage(grip, 0, 0)
      ctx.save()
      ctx.resetTransform()
      ctx.translate(221, 155)
      ctx.rotate(1.09)
      ctx.drawImage(stetson, -159, -133, 318, 266)
      ctx.restore()
      ctx.clip(new Path2D('M147 196 H241 V325 H150Z'))
      ctx.drawImage(grip, 0, 0)
      return piece
    }

    function pinch(id, item, bounds) {
      const grip = render('pinch', id)
      const piece = canvas(420, 420)
      const ctx = piece.getContext('2d')
      ctx.drawImage(grip, 12, 0, 380, 380)
      ctx.save()
      ctx.translate(124, 303)
      ctx.rotate(-0.24)
      ctx.scale(-1, 1)
      ctx.drawImage(item, ...bounds)
      ctx.restore()
      // The prop sits in front of the index finger and behind the thumb.
      ctx.clip(new Path2D('M148 196 H240 V298 H150 L147 252Z'))
      ctx.drawImage(grip, 12, 0, 380, 380)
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
      const genieHorse = canvas(456, 270)
      const rider = genieHorse.getContext('2d')
      rider.drawImage(horse, 0, 0)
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
        chess: pinch(id, knight, [-108, -108, 216, 216]),
        hat: wave(id),
        keycard: pinch(id, card, [-76, -88, 128, 166]),
        glove: render('glove', id),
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
