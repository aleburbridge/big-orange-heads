import { element } from '../shared'
import { watchField } from '../fieldCanvas'
import { portrait, type Mask } from '../../genie/selection'
import { colors } from '../../colors'
import type { Battle, Runner } from './match'
import { clamp, eyes, floor, hz, mouthY, targetY, ticks, width } from './rules'

type State = Battle['state']
const gold = '#ffd258',
  paper = '#fff1cd',
  ink = '#171317'
const height = 900

// The raised pose is the only slam warning. Land on the exact damage tick,
// even when another slam starts before the glove has finished recoiling.
export function fistPose(s: State, edge: number, bob: number, reduced: boolean) {
  const elapsed = s.tick - s.slam
  const recoil = s.slamX === edge ? clamp((23 - elapsed) / 19, 0, 1) ** 2 : 0
  const wind =
    s.action?.kind === 'slam' && s.action.x === edge
      ? (s.tick - s.action.start) / ticks(s.c.slamWarningSeconds)
      : 0
  const lift = 1 - (1 - Math.min(1, wind / 0.46)) ** 2
  const fall = Math.max(0, (wind - 0.68) / 0.32) ** 2
  const raised = lift - fall
  const impact = recoil * (1 - lift) + fall
  const idle = 1 - raised - impact
  const inset = s.c.slamWidth / 2
  return {
    x: edge + (edge ? -1 : 1) * (inset + idle * (92 - inset)),
    y: idle * (440 - bob * 1.55) + raised * (reduced ? 320 : 232) + impact * (floor - 158),
    raised,
    impact,
  }
}

export function renderer(screen: HTMLElement, state: State, mask?: Mask) {
  const heartCut = new Path2D(
    'M102 46 Q110 36 119 38 L128 55 140 47 128 32 140 25 151 38 157 32 170 44 163 57 174 95 180 95 Q175 54 187 18 L197 21 Q188 66 195 89 Q214 61 241 71 L238 85 Q205 79 211 98 Q232 120 233 139 Q264 152 280 147 L284 158 Q279 166 254 165 L269 202 Q320 240 298 332 Q290 387 219 357 L219 367 191 369 191 347 174 339 174 364 Q154 369 140 365 L137 314 Q117 297 117 282 Q70 248 106 170 L113 158 Q113 63 102 46 Z M146 135 L160 107 152 78 Q145 83 146 135 M181 148 Q181 119 205 138 Q189 140 181 148',
  )
  const stage = element(screen, 'div', 'heart-stage')
  const pose = element(stage, 'canvas', 'heart-puppet')
  pose.setAttribute('aria-hidden', 'true')
  const canvas = element(stage, 'canvas', 'heart-field')
  canvas.setAttribute('aria-label', 'Omega Genie · Shoot the eyes, then the heart')
  const puppet = pose.getContext('2d')!
  const front = canvas.getContext('2d')!
  let ctx = front
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const images = new Map<string, HTMLImageElement>()
  const prints = [
    'helix',
    'plasma',
    'sun',
    'burst',
    'spark',
    'coil',
    'dart',
    'anemone',
    'jelly',
    'crown',
    'rifle',
    'magazine',
    'jaw',
    'rib',
  ]
  const names = [
    'black',
    'gold',
    'eye',
    'grin',
    'genie',
    ...new Set(state.runners.map((r) => r.face ?? 'human')),
    'humanGlove',
    'orange',
    'slam',
    'binding',
    'cream',
    'ruby',
    'heart-model',
    'star',
    'green',
    'eclipse',
    'smoke',
    ...prints,
  ]
  for (const k of names) {
    const img = new Image()
    img.src =
      k === 'genie'
        ? portrait(mask)
        : k === 'slam'
          ? portrait(mask, 'slam')
          : import.meta.env.BASE_URL +
            'art/' +
            (prints.includes(k) ? 'omega/' : '') +
            k +
            (k === 'heart-model' ? '.png' : '.webp')
    images.set(k, img)
  }
  // A second impression of the clipping makes a hard, offset paper shadow.
  const shadows = new Map<string, HTMLCanvasElement>()
  function cut(name: string, x: number, y: number, w: number, h: number, angle = 0, flip = 1, lift = 0) {
    const img = images.get(name)!
    if (!img?.naturalWidth || !w || !h) return
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(flip, 1)
    if (lift) {
      let shadow = shadows.get(name)
      if (!shadow) {
        shadow = document.createElement('canvas')
        // A silhouette only needs the resolution of this field.
        const scale = canvas.width / width
        shadow.width = Math.ceil(img.naturalWidth * scale)
        shadow.height = Math.ceil(img.naturalHeight * scale)
        const shade = shadow.getContext('2d')!
        shade.drawImage(img, 0, 0, shadow.width, shadow.height)
        shade.globalCompositeOperation = 'source-in'
        shade.fillStyle = '#0c051cce'
        shade.fillRect(0, 0, shadow.width, shadow.height)
        shadows.set(name, shadow)
      }
      ctx.drawImage(shadow, -w / 2 + flip * lift * Math.sin(angle), -h / 2 + lift * Math.cos(angle), w, h)
    }
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
  function strip(name: string, x: number, y: number, x2: number, y2: number, size: number) {
    cut(name, (x + x2) / 2, (y + y2) / 2, Math.hypot(x2 - x, y2 - y), size, Math.atan2(y2 - y, x2 - x))
  }
  function label(text: string, x: number, y: number, size: number, color = ink, max = 500) {
    ctx.font = size + 'px Anton, Impact, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(text, x, y + 1, max)
  }
  function tape(name: string, x: number, y: number, w: number, h: number, angle = 0) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    const teeth = Math.ceil(w / 15)
    for (const side of [-1, 1])
      for (let i = 0; i <= teeth; i++)
        ctx.lineTo(side * (w / 2 - (i * w) / teeth), (side * h) / 2 + 2 * Math.sin(i * 69 + side))
    ctx.closePath()
    ctx.clip()
    cut(name, 0, 0, w + 4, h + 6)
    ctx.restore()
  }
  function sparks(x: number, y: number, time: number, n: number, length: number) {
    if (reduced) return
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        k = ((time + i * 13) % 20) / 20,
        size = 5 + (1 - k) * 16
      cut(
        i % 3 ? 'spark' : 'star',
        x + Math.cos(a) * length * k,
        y + Math.sin(a) * length * k,
        size,
        size * 1.3,
        a + time * 0.12,
      )
    }
  }
  // Small stepped loops for the puppet only. Aiming and collision cues stay on the combat clock.
  function terrain(t: number) {
    cut('black', 800, 450, 1600, 900)
    ctx.save()
    ctx.globalAlpha = 0.57
    cut('helix', 800 + Math.sin(t * 0.4) * 26, 310 + Math.cos(t * 0.5) * 17, 1730, 1275)
    ctx.globalAlpha = 0.52
    for (const side of [-1, 1]) {
      cut('coil', 800 + side * 650, 55, 652, 735, side * (0.8 + 0.06 * Math.sin(t)), side, 15)
      cut('jelly', 800 + side * 452, 211, 535, 698, side * (-0.49 + 0.065 * Math.sin(t * 2)), side, 14)
    }
    ctx.restore()
    // Keep the firing lane dark behind the runners.
    const shade = ctx.createLinearGradient(0, 370, 0, floor)
    shade.addColorStop(0, '#07051a00')
    shade.addColorStop(0.65, '#090417d6')
    shade.addColorStop(1, '#0b0510f0')
    ctx.fillStyle = shade
    ctx.fillRect(0, 370, width, floor - 370)
    for (const side of [-1, 1]) {
      cut('jelly', 800 + side * 865, 332, 449, 689, side * (0.06 * Math.sin(t * 2.1) + 0.33), -side, 13)
    }
  }
  function meter(x: number, y: number, w: number, h: number, ratio: number, material: string) {
    cut('cream', x + w / 2, y, w + 5, h + 5)
    cut('black', x + w / 2, y, w, h)
    const fill = w * clamp(ratio, 0, 1)
    if (fill > 0) cut(material, x + fill / 2, y, fill, h)
  }
  function bars(s: State) {
    const c = s.c
    for (const hp of [true, false]) {
      const side = hp ? -1 : 1,
        x = 800 + side * 385
      const amount = hp ? s.boss.hp / s.maxHp : s.energy / s.maxEnergy
      const threshold = hp ? c.heartPercent : c.boostBelowPercent
      const value = hp ? Math.ceil(amount * 100) + '%' : Math.floor(s.energy) + ' / ' + s.maxEnergy
      const boost = !hp && amount * 100 < threshold
      tape('binding', x, 54, 696, 95, side * 0.012)
      tape('black', x, 50, 686, 85, side * 0.012)
      label(hp ? 'HEALTH' : 'ENERGY', x - 267, 50, 29, paper, 106)
      meter(x - 196, 50, 380, 30, amount, hp ? 'ruby' : 'gold')
      for (let i = 1; i < 20; i++) cut('black', x - 196 + i * 19, 50, 2, 30)
      cut('dart', x - 196 + 3.8 * threshold, 50, 12, 49, Math.PI)
      label(value, x + 259, 50, 31, hp ? '#ff9286' : gold, 118)
      if (boost) sparks(x - 196 + 380 * amount, 50, s.tick, 14, 46)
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
  // Thread overlapping shell ribs between the sockets and the two hinged fists.
  function tendon(x: number, y: number, endX: number, endY: number, bend: number, thick: number) {
    const count = Math.ceil((Math.hypot(endX - x, endY - y) + Math.abs(bend) * 1.4) / (thick * 0.23))
    for (let i = 0; i <= count; i++) {
      const k = i / count
      const angle = Math.atan2(endY - y + 4 * bend * (1 - 2 * k), endX - x)
      cut('rib', x + (endX - x) * k, y + (endY - y) * k + 4 * bend * k * (1 - k), thick * 0.38, thick, angle)
    }
  }
  function monster(s: State, t: number) {
    const beat = (t * Math.PI * 2) / 1.05
    const bob = Math.sin(beat) * 8
    const split = s.opened < 0 ? 0 : reduced ? 1 : Math.min(1, (s.tick - s.opened + 1) / 25)
    const charging = s.action?.kind === 'blast' || s.action?.kind === 'locked'
    const jaw = charging ? 1 : 0.42 + 0.36 * Math.sin(beat + 0.4)
    cut('burst', 800, 268 + bob, 768, 604, t * 0.07, 1, 14)
    cut('anemone', 800, 277 + bob, 564, 500, -t * 0.12, 1, 16)
    for (const [i, x] of eyes.entries()) {
      const side = i ? 1 : -1,
        edge = i ? width : 0
      const { x: fistX, y: fistY, raised, impact } = fistPose(s, edge, bob, reduced)
      const curl = Math.sin(beat + 0.6) * 13
      tendon(788 + 200 * side, 279, x, 310, -137 + curl, 63)
      tendon(800 + 123 * side, 344, x, 299, 134 - curl, 58)
      tendon(x, 290, fistX, fistY - 68, -82 + curl, 89)
      cut('crown', x, 300, 345, 318, side * (-0.68 + t * 0.2), side, 16)
      cut('anemone', x, 310, 294, 249, -side * t * 0.31, side, 10)
      cut('eclipse', x, 310, 266, 194 * (1 - split), side * 0.08, side, 10)
      if (split) cut('coil', x, 310, 258, 188 * split, side * 0.08, side, 7)
      const blink = reduced ? 1 : 1 - 0.87 * Math.max(0, Math.cos(beat / 3 + i * 0.51 + 1)) ** 70
      const lid = s.opened < 0 ? blink : Math.max(0.085, blink * (1 - split))
      const gaze = reduced ? 0 : Math.round(2 * Math.sin(beat * 0.5)) * 6
      cut('eye', x + gaze, targetY, Math.min(294, s.c.weakSpotWidth * 1.48), 146 * lid, side * 0.066, side, 6)
      // Fold the wrist back, then spread the claws over the full striking width.
      cut('slam', fistX, fistY - 133, 288, 160, side * 1.4, -side, 9)
      cut('coil', fistX, fistY - 64, 205, 227, side * (0.72 + raised - 0.12 * jaw), side, 13)
      const spread = 53 + (Math.max(53, s.c.slamWidth / 2 - 40) - 53) * (raised + impact)
      for (let j = -1; j <= 1; j++) {
        const angle = side * 0.15 * (1 - raised) + j * 0.32
        cut('dart', fistX + j * spread, fistY + 93 - Math.abs(j) * 12, 49, 149, angle, side, 7)
      }
      cut(
        'humanGlove',
        fistX,
        fistY - 12,
        79 + 2 * spread,
        221,
        Math.PI - side * (0.16 + raised * 0.72),
        side,
        12,
      )
      if (edge === s.slamX && s.tick - s.slam < 12) sparks(fistX, floor, s.tick, 26, 153)
    }
    cut('eclipse', 800, 283, 437, 421, -t * 0.12, 1, 14)
    if (split) {
      ctx.save()
      ctx.globalAlpha = 0.64
      cut('sun', 800, targetY, 465 * split, 465 * split, t * 0.3)
      ctx.restore()
      heart(split * (0.83 + 0.045 * Math.max(0, Math.sin(beat))))
    }
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(800 + side * split * 164, 277 + bob)
      ctx.rotate(side * split * 0.26)
      ctx.beginPath()
      ctx.moveTo(0, -240)
      for (let y = -240; y <= 260; y += 17) ctx.lineTo(split * 17 * Math.sin(y * 8), y)
      ctx.lineTo(side * 330, 265)
      ctx.lineTo(side * 330, -240)
      ctx.closePath()
      ctx.clip()
      cut('genie', 0, -21, 341, 355, 0, 1, 14)
      cut('grin', 0, 111, 286, 100 + 22 * jaw, 0, 1, 9)
      ctx.restore()
      // Split the fossil's tooth rows with the mask when the heart is revealed.
      const opening = jaw * 0.36 + split * 0.51
      cut(
        'jaw',
        800 + side * (30 + split * 174 + opening * 72),
        467 + bob - 52 * split,
        53,
        164,
        -side * opening,
        -side,
        9,
      )
    }
  }
  function rifle(r: Runner, s: State) {
    const progress = r.reload ? clamp(1 - (r.reload - s.tick) / ticks(s.c.reloadSeconds), 0, 1) : 0
    const lower = reduced ? 0 : Math.min(1, progress * 5, (1 - progress) * 5)
    const eject = clamp((progress - 0.16) / 0.25, 0, 1)
    const insert = clamp((progress - 0.44) / 0.28, 0, 1)
    ctx.save()
    ctx.translate(25 + lower * 9, -78 + (s.tick - r.muzzle < 3 ? 5 : 0) + lower * 46)
    ctx.rotate(1.43 - lower * 1.45)
    if (reduced || progress < 0.16 || progress >= 0.72) cut('magazine', -5, 7, 24, 26)
    else if (progress < 0.41) {
      ctx.save()
      ctx.globalAlpha = 1 - eject * eject
      cut('magazine', -5 - eject * 29, 7 + eject * 54, 24, 26, eject * 1.4)
      ctx.restore()
    } else {
      cut('magazine', -5 + (1 - insert) * 30, 7 + (1 - insert) * 42, 24, 26, (insert - 1) * 0.46)
    }
    cut('rifle', 0, 0, 133, 42, 0, 1, 3)
    if (s.tick - r.muzzle < 3) cut('star', -71, -10, 32, 34)
    ctx.restore()
  }
  function runner(r: Runner, s: State, tag: number) {
    const { x, y } = r
    const stride = reduced || r.jumping >= 0 ? 0 : r.move * Math.sin(s.tick * 0.38)
    ctx.save()
    ctx.translate(x, y)
    if (r.safe > s.tick) cut('eclipse', 0, -55, 116, 134)
    for (const side of [-1, 1]) {
      const leg = side * stride * 13
      cut('humanGlove', side * 12 + leg, -13 - Math.max(0, leg), 22, 35, Math.PI + leg / 24, side)
    }
    cut('orange', 0, -38, 52, 51)
    cut(r.face ?? 'human', -10, -74, 66, 69, stride * 0.12, 1, 5)
    const guns = r.emplacements + Math.floor(r.iq / 50) * r.cards.filter((id) => id === 'galaxy').length
    for (let i = 0; i < Math.min(6, guns); i++)
      cut('rifle', (i % 2 ? -1 : 1) * (44 + Math.floor(i / 2) * 16), -90, 68, 22, Math.PI / 2)
    if (r.brave) sparks(25, -95, s.tick, 8, 20 + r.brave)
    if (r.shield) cut('eclipse', 33, -64, 55, 56)
    if (r.explosion > s.tick) sparks(0, -50, s.tick, 24, 109)
    rifle(r, s)
    if (r.dash) {
      const side = r.dashDir || -1
      if (!reduced && s.tick <= r.dashUntil && s.tick > 0) cut('smoke', -side * 49, -42, 170, 88, 0, side)
      cut('eclipse', side * 28, -40, 52, 54)
      cut('eye', side * 28, -40, 41, 25, 0, side)
    }
    if (s.tick < r.burnUntil) {
      cut('sun', 0, -14, 55, 55)
      sparks(0, -45, s.tick, 14, 58)
    }
    if (s.tick - r.hit < 10) sparks(0, -58, s.tick, 12, 59)
    ctx.restore()
    strip('cream', x - 6, y - 112, tag, y - 145, 3)
    tape('black', tag, y - 168, 132, 53)
    label(r.name, tag, y - 176, 22, colors[r.index], 121)
    meter(
      tag - 53,
      y - 155,
      106,
      7,
      r.hp / s.c.runnerHealth,
      r.hp > 0.25 * s.c.runnerHealth ? 'gold' : 'ruby',
    )
    if (r.reload) {
      tape('gold', tag, y - 210, 114, 31, -0.04)
      label('RELOAD', tag, y - 211, 18, ink)
      meter(tag - 49, y - 198, 98, 4, 1 - (r.reload - s.tick) / ticks(s.c.reloadSeconds), 'ruby')
    }
  }
  function laser(s: State, x: number, firing: boolean, armed: boolean, locked: boolean) {
    const dx = x - 800,
      dy = floor - mouthY,
      length = Math.hypot(dx, dy),
      w = s.c.blastWidth
    const age = firing ? (s.tick - s.beam) / 18 : 0
    const clock = reduced ? 0 : s.tick
    ctx.save()
    ctx.translate(800, mouthY)
    ctx.rotate(Math.atan2(dy, dx))
    // Aim, lock and impact all share the actual shot axis and hit width.
    const fade = 1 - age
    ctx.globalAlpha = fade
    if (locked || firing) {
      ctx.globalAlpha = firing ? fade : 0.32
      cut('plasma', length / 2, 0, length, w)
      if (firing) {
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        for (const side of [-1, 1]) {
          cut('helix', length / 2, side * w * 0.41, length * 1.3, w * 0.84, side * 0.09)
          cut('smoke', length * 0.52, side * w * 0.41, length * 1.44, w * 1.65, side * 0.34, side)
        }
        ctx.restore()
      }
      ctx.globalAlpha = fade
    }
    const core = firing ? w * 0.51 * fade : locked ? 15 : armed ? 10 : 5
    cut('ruby', length / 2, 0, length, core + 7)
    cut('plasma', length / 2, 0, length, core)
    ctx.globalCompositeOperation = 'lighter'
    cut('cream', length / 2, 0, length, core * 0.48)
    const count = firing ? 62 : locked ? 28 : 12
    if (!reduced)
      for (let i = 0; i < count; i++) {
        const k = (i * 0.618 + clock * (0.015 + 0.005 * (i % 4))) % 1
        const a = i * 2.4 + clock * 0.16
        const spread = (firing ? w * (0.57 + age * 0.77) : locked ? w * 0.38 : 16) * Math.sin(a)
        const d = (firing ? 16 : 9) * (1 + (i % 5) * 0.3)
        cut(i % 5 === 0 ? 'burst' : i % 3 ? 'spark' : 'star', k * length, spread, d * 1.3, d * 0.73, a)
      }
    ctx.restore()
    const size = firing ? 143 * fade : locked ? 94 : armed ? 75 : 48
    ctx.save()
    ctx.globalAlpha = fade
    cut('sun', 800, mouthY, size, size, clock * 0.04)
    cut('burst', 800, mouthY, size * 1.4, size * 1.4, -clock * 0.06)
    if (locked || firing) {
      cut('burst', x, floor, size * 2.4, size * 2.4, clock * 0.055)
      if (firing) {
        cut('sun', x, floor - 15, w * 1.4, w * 1.15)
        sparks(x, floor, s.tick, 48, w * 1.2)
      }
    }
    ctx.restore()
  }
  function shots(s: State) {
    const a = s.action,
      diameter = 2 * s.c.gooRadius
    if (a?.kind === 'goo') {
      // A trickle of goo follows the same arc as the released blob.
      for (let i = 0; i < 12; i++) {
        const t = (i + (reduced ? 0 : ((s.tick - a.start) % 6) / 6)) / 12
        cut('green', 800 + (a.x - 800) * t, mouthY + (floor - mouthY) * t * t, 9, 14, t)
      }
    }
    for (const b of s.blobs) {
      const t = 1 - (b.lands - s.tick) / ticks(s.c.gooFlightSeconds)
      if (t < 1) {
        const x = 800 + (b.x - 800) * t,
          y = mouthY + (floor - mouthY) * t * t
        cut('green', x, y, 39, 44, t)
        cut('spark', x, y, 61, 76, t)
      } else {
        const left = (b.lands + ticks(s.c.gooSeconds) - s.tick) / ticks(s.c.gooSeconds)
        tape('green', b.x, floor - 7, diameter, 12 + 12 * left)
      }
    }
    for (const w of s.waves) {
      const h = s.c.waveHeight
      for (let i = 3; i >= 0; i--)
        cut('sun', w.x - i * 23 * w.direction, floor - h / 2 + 4 * i, 58 - i * 6, h - i * 7, i)
      cut('spark', w.x, floor - h / 2, 43, h * 1.4)
    }
    if (a?.kind === 'blast' || a?.kind === 'locked') {
      const locked = a.kind === 'locked'
      laser(s, a.x, false, locked || s.tick - a.start >= ticks(s.c.blastHoldSeconds), locked)
    }
    if (s.tick - s.beam < 18) laser(s, s.beamX, true, true, true)
    if (s.tick < s.heatedUntil) {
      cut('sun', 800, mouthY, 67, 68)
      sparks(800, mouthY, s.tick, 20, 95)
    }
    if (s.tick - s.gun < 4) cut('star', 800, mouthY, 81, 84)
    for (const d of s.drops) {
      cut('star', d.x, floor - 26, 62, 58)
      cut('magazine', d.x, floor - 26, 32, 40, 0.3)
    }
    for (const g of s.copies) {
      ctx.save()
      ctx.globalAlpha = 0.65
      if (g.clone) cut(g.r.face ?? 'human', g.x, g.y - 65, 61, 68)
      cut('rifle', g.x + 12, g.y - 73, 94, 30, Math.PI / 2)
      ctx.restore()
    }
    for (const r of s.runners) if (s.tick < r.ray) strip('ruby', r.x, r.y - 105, r.x, targetY, 18)
    for (const q of s.quakes) cut('eclipse', q.x, floor - 23, 61, 48, q.x / 30)
    for (const r of s.runners)
      if (r.linked) {
        strip('green', r.x, r.y - 112, r.x, targetY, 21)
        strip('cream', r.x, r.y - 112, r.x, targetY, 6)
        cut('star', r.x, targetY, 62, 66)
      }
    for (const r of s.runners)
      if (s.tick - r.crash < 20) {
        const t = reduced ? 1 : (s.tick - r.crash) / 20
        cut(r.face ?? 'human', r.x + (800 - r.x) * t, r.y + (targetY - r.y) * t, 104, 113, t * 6)
        sparks(800, targetY, s.tick, 25, 102)
      }
    for (const b of s.shots) {
      if (b.giant) {
        cut('dart', b.x, b.y, 43, 119)
        continue
      }
      if (b.magazine) {
        cut('magazine', b.x, b.y, 49, 54, s.tick / 6)
        cut('star', b.x, b.y + 31, 38, 51)
        continue
      }
      if (b.echo) {
        if (b.echo === 'locked') strip('ruby', b.x, b.y, b.x, b.y + 132, 25)
        else cut(b.echo === 'slam' ? 'humanGlove' : 'sun', b.x, b.y, 96, 94)
        continue
      }

      if (b.human) cut('dart', b.x, b.y, 12, 43)
      else {
        cut('sun', b.x, b.y, 36, 36)
        cut('spark', b.x, b.y, 19, 37, Math.atan2(-b.vx, b.vy))
        if (b.hot) cut('star', b.x, b.y, 38, 38)
      }
    }
  }
  function runnerHealth(s: State) {
    tape('black', 800, 860, 1610, 112)
    cut('binding', 800, 811, width, 16)
    const w = (width - 60) / s.runners.length
    for (const [i, r] of s.runners.entries()) {
      const x = 30 + (i + 0.5) * w
      label(
        r.name + '  ' + (r.hp ? Math.ceil(r.hp) : 'OUT'),
        x,
        847,
        26,
        r.hp ? colors[r.index] : '#ff9286',
        w - 21,
      )
      meter(x - w * 0.4, 877, w * 0.8, 10, r.hp / s.c.runnerHealth, 'ruby')
    }
  }
  // Let the browser composite the two layers. Copying the finished screen back
  // into a pose cache forced a readback on every stop-motion beat.
  let previous = ''
  const assets = [...images.values()]
  function draw() {
    const s = state
    const t = reduced ? 0 : Math.floor(s.tick / hz / 0.07) * 0.07
    const moving =
      s.action?.kind === 'slam' || s.tick - s.slam < 24 || (s.opened >= 0 && s.tick - s.opened < 25)
    const key = [t, s.opened, s.action?.kind].join('/')
    // The round clock stays at zero during the entrance and countdown.
    if (!s.tick && previous === key) return
    if (moving || previous !== key) {
      ctx = puppet
      ctx.clearRect(0, 0, width, height)
      terrain(t)
      monster(s, t)
      ctx = front
      previous = !moving && assets.every((img) => img.complete) ? key : ''
    }
    front.clearRect(0, 0, width, height)
    if (s.tick - s.hit < 6) sparks(s.impactX, targetY, s.tick, 16, 82)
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
    runnerHealth(s)
  }
  const unwatch = watchField([pose, canvas], width, () => {
    previous = ''
    shadows.clear()
    draw()
  })
  return {
    draw,
    stop() {
      unwatch()
      stage.remove()
    },
  }
}
