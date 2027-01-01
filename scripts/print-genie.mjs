// Render the small game pieces and the offline studies from the live meshes.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'

const server = await createServer({
  optimizeDeps: { noDiscovery: true },
  server: { watch: null, host: '127.0.0.1', port: 0, open: false, hmr: false },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/studio', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto(server.resolvedUrls.local[0] + 'studio')
  const images = await page.evaluate(async () => {
    const { masks, defaultMask } = await import('/src/genie/selection.ts')
    const { paint, paintProp, loadMask } = await import('/src/genie/render.ts')
    const { props, fingers, fingertip } = await import('/src/genie/props.ts')
    const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })
    const face = canvas(900, 1060)
    const render = (prop, id, panels) => {
      const { width, height } = props[prop]
      const c = canvas(width, height)
      paintProp(c.getContext('2d'), 'opal', 0, prop, id, panels)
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
    const [print, gallop, surround, saturn] = await Promise.all([
      clipping('/assets/portraits/steeplechase.png'),
      clipping('/race/genie.webp'),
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

    // The static horse scrap uses pose ten. Ready animates the strip under a separate rider.
    const horse = canvas(384, 300)
    const mount = horse.getContext('2d')
    mount.setTransform(-1, 0, 0, 1, horse.width, 0)
    const cell = gallop.naturalWidth / 24
    mount.drawImage(gallop, 9 * cell, 0, cell, gallop.naturalHeight, 0, 36, 384, 288)

    art.horse = canvas(horse.width, horse.height)
    const jockey = art.horse.getContext('2d')
    jockey.drawImage(horse, 0, 0)
    jockey.drawImage(human, 114, 9, 132, 132)

    const nokia = await clipping('/assets/portraits/nokia.png')
    art.phone = canvas(252, 566)
    const handset = art.phone.getContext('2d')
    handset.translate(-118, -27)
    handset.clip(
      new Path2D(
        'M131 69 Q134 43 154 38 C183 26 297 26 325 39 Q342 46 346 68 C378 200 368 401 354 543 Q351 574 327 580 C296 591 196 593 165 584 Q145 578 142 551 C130 450 105 187 131 69Z',
      ),
    )
    handset.drawImage(nokia, 0, 0)

    art.oracle = canvas(780, 688)
    const oracle = art.oracle.getContext('2d')
    oracle.drawImage(surround, 0, 0)
    oracle.drawImage(human, 196, 82, 388, 388)
    // The separate blinking eye sits on Saturn above the face.
    oracle.translate(390, 84)
    oracle.scale(-1, 1)
    oracle.drawImage(saturn, -210, -80)

    const knight = await clipping('/assets/chess/knight.png')
    // Keep the white piece legible on the light squares of both boards.
    art.knight = canvas(320, 320)
    const board = art.knight.getContext('2d')
    board.shadowColor = '#2a182cd9'
    board.shadowBlur = 10
    board.shadowOffsetY = 4
    board.drawImage(knight, 10, 8, 300, 300)

    const photo = await clipping('/assets/portraits/stetson.jpg')
    const stetson = canvas(526, 296)
    const brim = stetson.getContext('2d')
    brim.translate(-40, -11)
    brim.clip(
      new Path2D(
        'M44 168 Q46 149 70 169 L140 225 163 226 167 215 174 211 177 188 Q193 100 215 56 Q244 1 272 17 L357 35 Q383 20 392 43 L408 80 Q426 149 426 224 L444 240 446 253 Q471 253 538 212 Q576 191 556 235 Q515 292 432 301 Q306 314 178 265 Q74 224 54 195 Q44 181 44 168Z',
      ),
    )
    brim.drawImage(photo, 0, 0)

    function contact(part) {
      const thumb = fingertip(part, 'thumb')
      const index = fingertip(part, 'index')
      return [(thumb.x + index.x) / 2, (thumb.y + index.y) / 2]
    }

    function wave(id) {
      const grip = render('brim', id)
      const [x, y] = contact('brim')
      const piece = canvas(420, 420)
      const ctx = piece.getContext('2d')
      // Lift the left tip of the brim with the thumb in front of the felt.
      ctx.translate(164, 285)
      // Scale the hand and hat around the same pinch point.
      ctx.save()
      ctx.rotate(0.1)
      ctx.scale(0.396, -0.396)
      ctx.translate(-x, -y)
      ctx.drawImage(grip, 0, 0)
      const hand = ctx.getTransform()
      ctx.restore()
      ctx.scale(0.9, 0.9)
      ctx.rotate(-1.08) // Tip the brim upward around the pinch, keeping the wrist still.
      ctx.translate(107, -70)
      ctx.rotate(-0.4)
      ctx.drawImage(stetson, -158, -89, 316, 178)
      ctx.setTransform(hand)
      ctx.drawImage(render('brim', id, fingers('brim', id, 'thumb')), 0, 0)
      return piece
    }

    function pinch(id, item, bounds) {
      const grip = render('pinch', id)
      const piece = canvas(420, 420)
      const ctx = piece.getContext('2d')
      const [x, y] = contact('pinch')
      ctx.drawImage(grip, 12, 0, 380, 380)
      ctx.save()
      ctx.translate(12 + (x * 380) / 420, (y * 380) / 420 + 18)
      ctx.rotate(-0.24)
      ctx.scale(-1, 1)
      ctx.drawImage(item, ...bounds)
      ctx.restore()
      // The prop sits in front of the index finger and behind the thumb.
      ctx.drawImage(render('pinch', id, fingers('pinch', id, 'thumb')), 12, 0, 380, 380)
      return piece
    }

    // The No. 100 illustration hangs by its cuff in the 1910 catalogue.
    // Turn it upright with its thumb toward the Steeplechase Face.
    const drawing = await clipping('/assets/portraits/spalding-glove.png')
    art.humanGlove = canvas(400, 480)
    const ink = art.humanGlove.getContext('2d')
    ink.setTransform(-1, 0, 0, -1, 375, 492)
    ink.clip(
      new Path2D(
        'M118 35 Q117 16 165 24 L179 31 Q190 17 228 20 Q262 16 254 64 L240 97 Q287 115 309 177 Q334 246 328 333 Q323 421 280 460 Q242 492 174 483 Q119 477 94 446 Q68 412 88 377 Q96 357 121 354 L108 329 Q88 346 53 343 Q20 340 20 292 Q21 228 55 170 Q86 116 124 102 L111 81 L98 86 95 81 110 74 110 66 Q80 64 85 43 Q88 28 115 40Z M111 59 L113 46 Q89 36 91 50 Q93 60 111 59Z',
      ),
      'evenodd',
    )
    ink.drawImage(drawing, 0, 0)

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
      const genieHorse = canvas(horse.width, horse.height)
      const rider = genieHorse.getContext('2d')
      rider.translate(180, 75)
      rider.rotate(0.12)
      paint(face.getContext('2d'), 'opal', 1, false, model, id)
      rider.drawImage(face, -68, -80, 136, 160)

      const path = id === defaultMask ? '' : 'masks/' + id + '/'
      const hand = offer(id)
      for (const [pose, c] of Object.entries({
        genie,
        genieHorse,
        hand,
        chess: pinch(id, knight, [-108, -108, 216, 216]),
        hat: wave(id),
        point: render('point', id),
        slam: render('slam', id),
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
