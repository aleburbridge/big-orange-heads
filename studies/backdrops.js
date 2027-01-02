// The stock comes from spec/clippings.json. All masks below cut the original prints.
const stock = {}
const prints = Promise.all(
  'black teal hercules meteor moon saturn chart eclipse planet plum gold cream clouds ruby star'
    .split(' ')
    .map((name) => {
      const image = (stock[name] = new Image())
      image.src = '../assets/sprites/art/' + name + '.webp'
      return image.decode()
    }),
)

// Draw once per cut or resize. Only the common camera moves after that.
function compose(stage, design, seed) {
  const scale = Math.min(stage.clientWidth / 1250, stage.clientHeight / 900)
  const w = stage.clientWidth / scale,
    h = stage.clientHeight / scale
  const resolution = Math.min(devicePixelRatio, 3840 / Math.max(stage.clientWidth, stage.clientHeight))
  const portrait = w < h
  const tau = Math.PI * 2
  function rand(min = 0, max = 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return min + ((max - min) * seed) / 4294967296
  }

  // Compensate for perspective at rest. Leave a little bleed for the edges when tilted.
  function sheet(depth) {
    const canvas = document.createElement('canvas')
    const zoom = 1 - depth / 172
    canvas.style.transform = 'translateZ(calc(var(--unit) * ' + depth + ')) scale(' + zoom + ')'
    canvas.width = Math.ceil(stage.clientWidth * resolution * 1.1)
    canvas.height = Math.ceil(stage.clientHeight * resolution * 1.1)
    if (depth > -28) canvas.style.filter = 'drop-shadow(3px 6px 5px #100b1c70)'
    stage.append(canvas)
    const pen = canvas.getContext('2d')
    pen.scale(canvas.width / (w * 1.1), canvas.height / (h * 1.1))
    pen.translate(w * 0.05, h * 0.05)
    return pen
  }

  function place(p, name, x, y, width, angle = 0, shadow = 0) {
    const img = stock[name],
      height = (width * img.height) / img.width
    p.save()
    p.translate(x, y)
    p.rotate(angle)
    if (shadow) {
      const lift = shadow * scale * resolution
      p.shadowColor = '#100717ad'
      p.shadowBlur = lift * 1.5
      p.shadowOffsetX = lift * 0.55
      p.shadowOffsetY = lift
    }
    p.drawImage(img, -width / 2, -height / 2, width, height)
    p.restore()
  }

  // Feather small patches of the star plate into the backing stock at print scale.
  // Only the mask varies in opacity. No dye or synthetic grain is added.
  function ground(name) {
    const p = sheet(-28)
    const bounds = [-w * 0.06, -h * 0.06, w * 1.12, h * 1.12]
    p.drawImage(stock.black, ...bounds)
    p.globalAlpha = name === 'plum' ? 0.64 : 0.72
    if (name === 'meteor') {
      p.drawImage(stock.meteor, 0, 0, 465, 320, ...bounds)
    } else {
      p.drawImage(stock[name], ...bounds)
    }
    const stamp = document.createElement('canvas')
    stamp.width = stamp.height = 384
    const patch = stamp.getContext('2d')
    const mask = patch.createRadialGradient(192, 192, 88, 192, 192, 192)
    mask.addColorStop(0, 'black')
    mask.addColorStop(1, 'transparent')
    p.globalAlpha = name === 'teal' ? 0.24 : 0.14
    for (let y = 0; y < h + 185; y += 210) {
      for (let x = 0; x < w + 185; x += 210) {
        patch.globalCompositeOperation = 'copy'
        patch.drawImage(stock.hercules, rand(0, 536), rand(0, 306), 384, 384, 0, 0, 384, 384)
        patch.globalCompositeOperation = 'destination-in'
        patch.fillStyle = mask
        patch.fillRect(0, 0, 384, 384)
        p.save()
        p.translate(x + 38 * Math.sin(x * 0.17 + y), y + 42 * Math.cos(y * 0.34 - x))
        p.rotate(rand(0, tau))
        p.drawImage(stamp, -192, -192)
        p.restore()
      }
    }
    p.globalAlpha = 1
    return p
  }

  function cut(p, path, paper, x, y, width, height) {
    p.save()
    p.clip(path, 'evenodd')
    p.drawImage(stock[paper], x, y, width, height)
    p.restore()
  }

  function ring(p, x, y, r, thickness, paper) {
    const mask = new Path2D()
    for (const radius of [r, r - thickness]) {
      mask.moveTo(x + radius, y)
      mask.arc(x, y, radius, 0, tau)
    }
    cut(p, mask, paper, x - r, y - r, 2 * r, 2 * r)
  }

  // Punched pinholes, four-point slivers and a few full circus poster stars.
  function stars(p, count, size) {
    for (let i = 0; i < count; i++) {
      const x = rand(-0.04, 1.04) * w,
        y = rand(-0.04, 1.04) * h
      if (size > 4 && y < 0.088 * h) continue
      if (size > 4 && x > 0.22 * w && x < 0.78 * w && y > 0.16 * h && y < 0.85 * h) continue
      const r = size * rand(0.32, 1)
      p.globalAlpha = rand(0.42, 0.98)
      if (size < 4) {
        p.drawImage(stock.cream, x, y, r, r * rand(0.75, 1.25))
      } else if (rand() < 0.25) {
        place(p, 'star', x, y, r * 1.65, rand(-0.55, 0.55), r * 0.14)
      } else {
        p.save()
        p.translate(x, y)
        p.rotate(rand(-0.3, 0.3))
        const path = new Path2D()
        for (let j = 0; j < 8; j++) {
          const a = (tau * j) / 8,
            length = j % 2 ? 0.23 * r : r
          path.lineTo(Math.cos(a) * length * 0.76, Math.sin(a) * length)
        }
        cut(p, path, rand() > 0.5 ? 'gold' : 'cream', -r, -r, r * 2, r * 2)
        p.restore()
      }
    }
    p.globalAlpha = 1
  }

  function corona(p, x, y, r, n, reach, paper) {
    const path = new Path2D()
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        spread = (rand(0.08, 0.38) * tau) / n
      const length = r + rand(0.16, 1) * reach
      path.moveTo(x + Math.cos(a - spread) * r, y + Math.sin(a - spread) * r)
      path.lineTo(x + Math.cos(a) * length, y + Math.sin(a) * length)
      path.lineTo(x + Math.cos(a + spread) * r, y + Math.sin(a + spread) * r)
    }
    const extent = r + reach
    cut(p, path, paper, x - extent, y - extent, 2 * extent, 2 * extent)
  }

  // Each bank is a torn strip with several different lobes. A displaced second
  // cut exposes the narrow backing paper under the paint.
  function bank(p, right, top, span, rise, paper) {
    p.save()
    p.translate(right ? w : 0, top ? 0 : h)
    p.scale(right ? -1 : 1, top ? -1 : 1)
    // Trace overlapping rounded lobes along a sloping cut without stretching the print.
    const edge = new Path2D()
    edge.moveTo(-0.06 * w, 0.06 * h)
    const swell = Math.min(108, rise * 0.48)
    const lobes = []
    for (let x = -0.07 * w; x < span; x += rand(0.47, 1.03) * swell) {
      const r = rand(0.54, 1.12) * swell
      lobes.push({ x, y: rise * Math.max(0, 1 - x / span) ** 1.55 - r * 0.53, r })
    }
    for (let x = -0.06 * w; x < span + swell * 1.2; x += rand(1, 3.2)) {
      let y = rise * Math.max(0, 1 - x / span) ** 1.55 - swell * 0.22
      for (const lobe of lobes) {
        const t = (x - lobe.x) / lobe.r
        if (Math.abs(t) < 1) y = Math.max(y, lobe.y + lobe.r * Math.sqrt(1 - t * t))
      }
      edge.lineTo(x, -y + rand(-1.8, 1.8))
    }
    edge.lineTo(span + swell * 1.2, 0.06 * h)
    edge.closePath()
    const width = span + 0.08 * w + 1.25 * swell
    const height = rise * 2 + 0.1 * h
    p.translate(1, -6)
    cut(p, edge, paper, -0.07 * w, -rise * 2, width, height)
    p.translate(-1, 6)
    p.clip(edge)
    const zoom = Math.max(width / 510, height / 340)
    const left = rand(0, 518 - width / zoom),
      upper = rand(7, 356 - height / zoom)
    p.drawImage(stock.clouds, left, upper, width / zoom, height / zoom, -0.07 * w, -rise * 2, width, height)
    p.restore()
  }

  function clouds() {
    const sky = ground('teal')
    stars(sky, 1300, 2.6)
    const moon = sheet(-20)
    const x = w * rand(0.072, 0.105),
      y = h * (portrait ? rand(0.15, 0.22) : rand(0.265, 0.34)),
      r = rand(54, 76)
    corona(moon, x, y, r + 8, 52, 62, 'gold')
    ring(moon, x, y, r + 4, 6, 'cream')
    place(moon, 'moon', x, y, r * 2, rand(-0.45, 0.7), 4)
    stars(moon, 70, 10)
    const far = sheet(-13)
    const rise = portrait ? 680 : h
    bank(far, false, false, w * rand(0.24, 0.29), rise * rand(0.32, 0.44), 'cream')
    bank(far, true, false, w * rand(0.22, 0.31), rise * rand(0.36, 0.52), 'gold')
    if (portrait) bank(far, true, true, w * rand(0.17, 0.25), rise * 0.19, 'cream')
    const near = sheet(-4)
    stars(near, 35, 18)
    bank(near, true, false, w * rand(0.31, 0.38), rise * 0.16, 'cream')
    bank(near, false, false, w * rand(0.26, 0.34), rise * 0.14, 'gold')
  }

  function orrery() {
    const sky = ground('meteor')
    stars(sky, 520, 2)
    const plate = sheet(-21)
    const x = rand(-0.07, -0.032) * w,
      y = h * (portrait ? 0.18 : rand(0.418, 0.465)),
      r = Math.min(270, rand(0.152, 0.18) * w)
    ring(plate, x, y, r + 10, 12, 'gold')
    place(plate, 'chart', x, y, r * 2, rand(-1, 1), 5)
    const orbit = sheet(-14)
    // Thin annular cuts in the chart and foil. Satellite centres follow the same arcs.
    for (let i = 0; i < 5; i++) {
      const radius = (0.36 + i * 0.15) * w
      orbit.globalAlpha = 0.65
      ring(orbit, x, y, radius, rand(1.1, 2.6), i % 2 ? 'chart' : 'gold')
      if (i % 2 === 0) ring(orbit, x, y, radius + 6, 1, 'cream')
      if (i === 0 || i === 4) {
        const marks = new Path2D()
        for (let j = -160; j < 160; j++) {
          const a = j * 0.0125,
            length = j % 5 === 0 ? 14 : 5
          const dx = Math.cos(a),
            dy = Math.sin(a)
          marks.moveTo(x + dx * radius, y + dy * radius)
          marks.lineTo(x + dx * (radius + length) - dy * 1.6, y + dy * (radius + length) + dx * 1.6)
          marks.lineTo(x + dx * (radius + length), y + dy * (radius + length))
        }
        cut(orbit, marks, 'cream', -w * 0.06, -h * 0.06, w * 1.12, h * 1.12)
      }
      orbit.globalAlpha = 1
      const angle = rand(-0.17, 0.29)
      place(orbit, 'star', x + radius * Math.cos(angle), y + radius * Math.sin(angle), rand(14, 28), rand())
    }
    stars(orbit, 52, 7)
    const planets = sheet(-7)
    const a = portrait ? 0.2 : Math.asin((h * 0.14 - y) / (0.36 * w))
    place(
      planets,
      'planet',
      x + 0.36 * w * Math.cos(a),
      y + 0.36 * w * Math.sin(a),
      rand(62, 98),
      rand(-0.56, 0.44),
      9,
    )
    const b = rand(-0.096, 0.015)
    place(
      planets,
      'saturn',
      x + 0.96 * w * Math.cos(b),
      y + 0.96 * w * Math.sin(b),
      Math.min(400, w * rand(0.21, 0.26)),
      rand(-0.88, -0.4),
      12,
    )
    stars(sheet(-2), 26, 14)
  }

  function velvet() {
    const sky = ground('plum')
    const x = w * rand(0.038, 0.081),
      y = h * (portrait ? rand(0.8, 0.9) : rand(0.32, 0.468))
    const rays = sheet(-21)
    const radius = Math.hypot(w, h) * 1.1
    const path = new Path2D()
    for (let a = -Math.PI; a < Math.PI; a += rand(0.11, 0.21)) {
      const end = a + rand(0.03, 0.092)
      path.moveTo(x, y)
      path.lineTo(x + radius * Math.cos(a), y + radius * Math.sin(a))
      path.lineTo(x + radius * Math.cos(end), y + radius * Math.sin(end))
    }
    rays.globalAlpha = 0.54
    cut(rays, path, 'plum', -w * 0.06, -h * 0.06, w * 1.12, h * 1.12)
    stars(sky, 630, 2.1)
    stars(rays, 62, 8)
    const sun = sheet(-13)
    const r = rand(100, 132)
    corona(sun, x, y, r, 41, 220, 'ruby')
    corona(sun, x, y, r, 76, 134, 'gold')
    ring(sun, x, y, r + 16, 24, 'chart')
    ring(sun, x, y, r + 3, 8, 'gold')
    place(sun, 'eclipse', x, y, 2 * r, rand(-1, 1), 6)
    const front = sheet(-5)
    stars(front, 32, 16)
    const cx = w * rand(0.83, 0.925),
      cy = h * rand(0.215, 0.325)
    ring(front, cx, cy, 97, 1.6, 'gold')
    ring(front, cx, cy, 88, 3, 'chart')
    place(front, 'planet', cx, cy, 114, rand(-0.5, 0.5), 9)
  }

  stage.replaceChildren()
  if (design === 'original') return
  const designs = { clouds, orrery, velvet }
  designs[design]()
}
