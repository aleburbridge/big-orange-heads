import { portrait, type Mask } from '../../genie/selection'
import { colors } from '../../colors'
import type { Battle, Runner } from './match'
import { clamp, eyes, floor, hz, mouthY, targetY, ticks, width } from './rules'

type State = Battle['state']
const gold = '#ffd258',
  paper = '#fff1cd',
  red = '#ed453d',
  ink = '#171317'
const height = 900

export function renderer(canvas: HTMLCanvasElement, mask?: Mask) {
  const heartCut = new Path2D(
    'M102 46 Q110 36 119 38 L128 55 140 47 128 32 140 25 151 38 157 32 170 44 163 57 174 95 180 95 Q175 54 187 18 L197 21 Q188 66 195 89 Q214 61 241 71 L238 85 Q205 79 211 98 Q232 120 233 139 Q264 152 280 147 L284 158 Q279 166 254 165 L269 202 Q320 240 298 332 Q290 387 219 357 L219 367 191 369 191 347 174 339 174 364 Q154 369 140 365 L137 314 Q117 297 117 282 Q70 248 106 170 L113 158 Q113 63 102 46 Z M146 135 L160 107 152 78 Q145 83 146 135 M181 148 Q181 119 205 138 Q189 140 181 148',
  )
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const images = new Map<string, HTMLImageElement>()
  const names = [
    'black',
    'hercules',
    'meteor',
    'eclipse',
    'chart',
    'eye',
    'grin',
    'genie',
    'butterfly',
    'human',
    'humanGlove',
    'orange',
    'saturn',
    'palm',
    'binding',
    'cream',
    'ruby',
    'moon',
    'heart-model',
    'ak47',
    'star',
    'green',
  ]
  for (const k of names) {
    const img = new Image()
    img.src =
      k === 'genie'
        ? portrait(mask)
        : k === 'palm'
          ? portrait(mask, 'hand')
          : import.meta.env.BASE_URL + 'art/' + k + (['heart-model', 'ak47'].includes(k) ? '.png' : '.webp')
    images.set(k, img)
  }
  function cut(name: string, x: number, y: number, w: number, h: number, angle = 0, flip = 1) {
    const img = images.get(name)!
    if (!img?.naturalWidth) return
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(flip, 1)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
  function box(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function label(text: string, x: number, y: number, size: number, color = ink, max = 500) {
    ctx.font = 'bold ' + size + 'px "Courier New",monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(text, x, y, max)
  }
  function tape(name: string, x: number, y: number, w: number, h: number, angle = 0) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    const teeth = Math.ceil(w / 15)
    for (const side of [-1, 1])
      for (let i = 0; i <= teeth; i++) {
        ctx.lineTo(side * (w / 2 - (i * w) / teeth), (side * h) / 2 + 2 * Math.sin(i * 69 + side))
      }
    ctx.closePath()
    ctx.clip()
    cut(name, 0, 0, w + 4, h + 6)
    ctx.restore()
  }
  function line(x: number, y: number, endX: number, endY: number, weight: number, color: string) {
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(endX, endY)
    ctx.stroke()
  }
  function sparks(x: number, y: number, time: number, n: number, length: number) {
    if (reduced) return
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        k = ((time + i * 13) % 20) / 20
      const dx = Math.cos(a) * length,
        dy = Math.sin(a) * length
      line(x + k * dx, y + k * dy, x + (k + 0.1) * dx, y + (k + 0.1) * dy, 3, i % 2 ? gold : paper)
    }
  }
  // Reuse the fixed paper layers once their source images have loaded.
  let backdrop: HTMLCanvasElement | undefined
  function terrain() {
    if (backdrop) {
      ctx.drawImage(backdrop, 0, 0)
      return
    }
    box(0, 0, width, height, ink)
    cut('hercules', 800, 430, 1600, 1450)
    cut('meteor', 90, 350, 590, 830, 0.1)
    cut('meteor', 1510, 350, 590, 830, -0.1, -1)
    box(0, 0, width, height, '#10101edb')
    ctx.save()
    ctx.globalAlpha = 0.5
    cut('chart', 800, 230, 1110, 1110)
    ctx.restore()
    for (const side of [-1, 1]) {
      const x = 800 + side * 630
      cut('moon', x + side * 158, 590, 416, 420, side * 0.43)
      cut('saturn', x, 553, 297, 146, 0.6 * side)
      cut('butterfly', x - side * 120, 223, 1040, 611, -side * 0.16)
    }
    const shade = ctx.createLinearGradient(0, 405, 0, floor)
    shade.addColorStop(0, '#17102100')
    shade.addColorStop(0.6, '#171021ae')
    shade.addColorStop(1, '#171021f0')
    ctx.fillStyle = shade
    ctx.fillRect(0, 405, width, floor - 405)
    tape('cream', 800, 865, 1610, 128)
    tape('binding', 800, 810, 1610, 15)
    for (let i = 0; i < width; i += 25) box(i, 817, 2, i % 100 ? 9 : 19, ink)
    if ([...images.values()].every((img) => img.complete)) {
      backdrop = document.createElement('canvas')
      backdrop.width = width
      backdrop.height = height
      backdrop.getContext('2d')!.drawImage(canvas, 0, 0)
    }
  }
  function bars(s: State) {
    const c = s.c,
      start = 339,
      w = 940
    tape('black', 800, 68, 1272, 119, -0.003)
    const hp = s.boss.hp / s.maxHp
    for (const [y, amount, color, threshold, title] of [
      [36, hp, red, c.heartPercent, 'HEALTH'],
      [85, s.energy / s.maxEnergy, gold, c.boostBelowPercent, 'ENERGY'],
    ] as const) {
      box(start - 3, y - 3, w + 6, 38, paper)
      box(start, y, w, 32, '#362c33')
      box(start, y, w * amount, 32, color)
      box(start, y, w * amount, 6, '#fff5')
      for (let i = 1; i < 20; i++) box(start + (i * w) / 20, y, 2, 32, ink + '77')
      label(title, 252, y + 18, 28, paper)
      const value =
        title === 'ENERGY' ? Math.floor(s.energy) + '/' + s.maxEnergy : Math.ceil(amount * 100) + '%'
      label(value, 1351, y + 18, 29, color, 125)
      const x = start + (w * threshold) / 100
      box(x - 3, y - 2, 6, 36, paper)
      if (title === 'ENERGY') {
        box(x - 30, y - 2, 60, 36, paper)
        label(threshold + '%', x, y + 17, 23)
        if (amount * 100 < threshold) {
          sparks(start + w * amount, y + 16, s.tick, 28, 72)
          label('×' + c.boostMultiplier, 1461, y + 15, 30, gold)
        }
      }
    }
  }
  function heart(scale: number) {
    ctx.save()
    ctx.translate(800, targetY)
    ctx.scale(scale, scale)
    ctx.translate(-190, -200)
    ctx.clip(heartCut, 'evenodd')
    cut('heart-model', 190, 200, 380, 400)
    ctx.restore()
  }
  function monster(s: State) {
    const t = reduced ? 0 : s.tick / hz,
      bob = Math.sin(t * 2) * 7
    const split = s.opened < 0 ? 0 : reduced ? 1 : Math.min(1, (s.tick - s.opened) / 25)
    for (const [i, x] of eyes.entries()) {
      const side = i ? 1 : -1,
        edge = i ? width : 0
      const wind =
        s.action?.kind === 'slam' && s.action.x === edge
          ? (s.tick - s.action.start) / ticks(s.c.slamWarningSeconds)
          : 0
      const slam = s.slamX === edge ? clamp(1 - (s.tick - s.slam) / 23, 0, 1) : 0
      const fall = Math.max(0, (wind - 0.7) / 0.3) ** 2
      const fistY = 359 + bob - wind * 94 + fall * 423 + slam * 329
      const fistX = edge - (side * s.c.slamWidth) / 2
      cut('palm', fistX, fistY - 173, 296, 146, side * 1.4, side)
      cut('humanGlove', fistX, fistY, 197, 273, Math.PI - side * (0.18 + wind * 0.34), side)
      cut('eclipse', x, targetY, 284, 284, t * 0.18 * side)
      cut('chart', x, targetY, 265, 265, -t * 0.22 * side)
      cut('orange', x, targetY, 225, 219)
      const blink = reduced ? 1 : 1 - 0.77 * Math.max(0, Math.cos(t * 1.45 + i * 0.6)) ** 100
      const lid = s.opened < 0 ? blink : Math.max(0.065, blink * (1 - split))
      cut('eye', x, targetY, s.c.weakSpotWidth * 1.32, 130 * lid, 0.055 * side, side)
      if (s.opened < 0) {
        tape('ruby', x, targetY + 107, 109, 44, side * 0.08)
        label('×' + s.c.weakSpotMultiplier, x, targetY + 107, 34, paper)
      }
      if (wind) {
        const left = i ? width - s.c.slamWidth : 0
        box(left, 440, s.c.slamWidth, floor - 440, '#ff382942')
        tape('ruby', fistX, 550, s.c.slamWidth - 15, 57)
        label('SLAM', fistX, 550, 38, paper)
        box(left, floor - 12, s.c.slamWidth * wind, 12, gold)
      }
      if (slam) sparks(fistX, floor, s.tick, 26, 153)
    }
    cut('eclipse', 800, 285, 515, 515, -t * 0.05)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(800 + side * split * 154, 286 + bob)
      ctx.rotate(side * split * 0.22)
      ctx.beginPath()
      ctx.moveTo(0, -240)
      for (let y = -240; y <= 250; y += 17) ctx.lineTo(split * 17 * Math.sin(y * 8), y)
      ctx.lineTo(side * 300, 250)
      ctx.lineTo(side * 300, -240)
      ctx.closePath()
      ctx.clip()
      cut('genie', 0, -13, 357, 420)
      cut('grin', 0, 126, 315, 132 + Math.sin(t * 9) * 6)
      ctx.restore()
    }
    if (split) {
      heart(split * (0.81 + 0.045 * Math.max(0, Math.sin(t * 9))))
      tape('ruby', 800, 472, 109, 44, -0.04)
      label('×' + s.c.weakSpotMultiplier, 800, 472, 34, paper)
    }
    if (s.tick - s.hit < 6) sparks(s.impactX, targetY, s.tick, 16, 82)
  }
  function runner(r: Runner, s: State, tag: number) {
    const { x, y } = r
    const stride = reduced || r.jumping >= 0 ? 0 : r.move * Math.sin(s.tick * 0.38)
    const tone = colors[r.index]
    ctx.save()
    ctx.translate(x, y)
    for (const side of [-1, 1]) {
      const leg = side * stride * 13
      cut('humanGlove', side * 12 + leg, -13 - Math.max(0, leg), 22, 35, Math.PI + leg / 24, side)
    }
    cut('orange', 0, -38, 52, 51)
    cut('human', -10, -74, 66, 69, stride * 0.12)
    cut('ak47', 25, -78 + (s.tick - r.muzzle < 3 ? 5 : 0), 124, 43, Math.PI / 2 - 0.14)
    if (s.tick - r.muzzle < 3) cut('star', 18, -138, 31, 32)
    if (r.dash) {
      const side = r.dashDir || -1
      if (!reduced && s.tick <= r.dashUntil && s.tick > 0)
        for (const dy of [-12, 0, 12]) line(0, -40 + dy, -side * (85 - Math.abs(dy) * 2), -40 + dy, 4, tone)
      cut('eclipse', side * 28, -40, 52, 54)
      cut('eye', side * 28, -40, 41, 25, 0, side)
    }
    if (s.tick < r.burnUntil) {
      cut('star', 0, -14, 48, 45)
      sparks(0, -45, s.tick, 14, 58)
    }
    if (s.tick - r.hit < 10) {
      sparks(0, -58, s.tick, 12, 59)
      box(-32, -118, 64, 7, red)
    }
    ctx.restore()
    line(x - 6, y - 112, tag, y - 145, 3, tone)
    tape('black', tag, y - 168, 132, 53)
    label(r.name, tag, y - 175, 23, tone, 121)
    box(tag - 53, y - 155, 106, 8, '#6b4849')
    box(tag - 53, y - 155, (106 * r.hp) / s.c.runnerHealth, 8, r.hp > 0.25 * s.c.runnerHealth ? tone : red)
  }
  function beam(x: number, size: number, color: string) {
    line(800, mouthY, x, floor, size, color)
  }
  function shots(s: State) {
    const a = s.action
    const diameter = 2 * s.c.gooRadius
    if (a?.kind === 'goo') {
      beam(a.x, 5, '#98fb6c')
      tape('green', a.x, floor - 8, diameter, 14)
    }
    for (const b of s.blobs) {
      const t = 1 - (b.lands - s.tick) / ticks(s.c.gooFlightSeconds)
      if (t < 1) {
        const x = width / 2 + (b.x - width / 2) * t
        const y = mouthY + (floor - mouthY) * t * t
        cut('eclipse', x, y, 54, 54)
        tape('green', x, y, 38, 35, t)
        line(b.x - s.c.gooRadius, floor, b.x + s.c.gooRadius, floor, 4, '#98fb6c')
      } else {
        const left = b.lands + ticks(s.c.gooSeconds) - s.tick
        tape('green', b.x, floor - 6, diameter, 24)
        line(
          b.x - s.c.gooRadius,
          floor,
          b.x - s.c.gooRadius + (diameter * left) / ticks(s.c.gooSeconds),
          floor,
          6,
          '#98fb6c',
        )
      }
    }
    for (const w of s.waves) {
      const h = s.c.waveHeight
      for (let i = 3; i >= 0; i--)
        cut('star', w.x - i * 23 * w.direction, floor - h / 2 + 4 * i, 53 - i * 6, h - i * 7, i)
      line(w.x, floor, w.x, floor - h, 9, red)
    }
    if (a?.kind === 'blast' || a?.kind === 'locked') {
      const locked = a.kind === 'locked',
        armed = locked || s.tick - a.start >= ticks(s.c.blastHoldSeconds)
      if (locked) beam(a.x, s.c.blastWidth, '#ff423138')
      beam(a.x, locked ? 14 : armed ? 8 : 4, '#ff352a')
      if (armed) beam(a.x, locked ? 6 : 2, paper)
      sparks(800, mouthY, s.tick, 19, 62)
    }
    if (s.tick - s.beam < 11) {
      ctx.save()
      ctx.globalAlpha = 1 - (s.tick - s.beam) / 11
      beam(s.beamX, s.c.blastWidth, red)
      beam(s.beamX, s.c.blastWidth * 0.78, gold)
      beam(s.beamX, s.c.blastWidth * 0.58, '#fff')
      ctx.restore()
    }
    if (s.tick < s.heatedUntil) {
      cut('star', 800, mouthY, 58, 61)
      sparks(800, mouthY, s.tick, 20, 95)
    }
    if (s.tick - s.gun < 4) cut('star', 800, mouthY, 81, 84)
    for (const b of s.shots) {
      const x = b.x - b.vx * 0.024,
        y = b.y - b.vy * 0.024
      line(b.x, b.y, x, y, b.human ? 8 : 21, ink)
      line(b.x, b.y, x, y, b.human ? 5 : 16, b.human ? paper : red)
      if (b.hot) cut('star', x, y, 38, 38)
      if (!b.human) line(b.x, b.y, x, y, 6, gold)
    }
  }
  return (s: State) => {
    terrain()
    monster(s)
    bars(s)
    shots(s)
    // Keep name tags in the same left-to-right order when players share an eye.
    const live = s.runners.filter((r) => r.hp).sort((a, b) => a.x - b.x)
    let next = 69
    live.forEach((r, i) => {
      const tag = clamp(r.x, next, width - 69 - 138 * (live.length - 1 - i))
      runner(r, s, tag)
      next = tag + 138
    })
    label('OMEGA GENIE', 163, 865, 31)
    const w = 1070 / s.runners.length
    for (const [i, r] of s.runners.entries()) {
      const x = 319 + (i + 0.5) * w
      label(r.name + ' ' + (r.hp ? Math.ceil(r.hp) : 'OUT'), x, 863, 26, r.hp ? ink : '#982628', w - 13)
      box(x - w * 0.42, 880, w * 0.84, 7, '#b9a68c')
      box(x - w * 0.42, 880, (w * 0.84 * r.hp) / s.c.runnerHealth, 7, '#b12e2d')
    }
    label(s.runners.filter((r) => r.hp).length + ' LEFT', 1490, 865, 29)
  }
}
