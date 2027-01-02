import { element } from '../shared'
import { watchField } from '../fieldCanvas'
import { preloadImage } from '../../imageAssets'
import { portrait, type Mask } from '../../genie/selection'
import { colors } from '../../colors'
import { slamProgress, swipeX, rays, type Ray } from './weapons'
import { active, falseEyes, hostageX, puppet, toothX, orb } from './special'
import type { Battle, Runner } from './match'
import { clamp, eyes, floor, hz, introMs, mouthY, targetY, ticks, width } from './rules'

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
  const a = s.follow?.x === edge ? s.follow : s.action
  const plant = s.planted.find((h) => h.edge === edge)
  if (plant) return { x: plant.x, y: floor - 158, raised: 0, impact: 1 }
  if (s.swipe && (s.swipe.both || s.swipe.edge === edge))
    return { x: swipeX(s, s.swipe, edge), y: floor - 105, raised: 0, impact: 1 }
  const wind = a?.kind === 'slam' && (a.mode === 'clap' || (a.edge ?? a.x) === edge) ? slamProgress(s, a) : 0
  const lift = 1 - (1 - Math.min(1, wind / 0.46)) ** 2
  const fall = Math.max(0, (wind - 0.68) / 0.32) ** 2
  const raised = lift - fall
  const impact = recoil * (1 - lift) + fall
  const idle = 1 - raised - impact
  const sideways = a?.mode === 'clap' || a?.mode === 'backhand'
  const inset = s.c.slamWidth / 2
  const center = edge ? width - inset : inset
  const from = (edge ? width - 92 : 92) * (1 - recoil) + s.slamCenter * recoil
  const to = a?.mode === 'elbow' ? a.x : center
  return {
    x: from + (to - from) * lift,
    y:
      idle * (440 - bob * 1.55) +
      raised * (sideways ? 510 : reduced ? 320 : 232) +
      impact * (floor - (sideways ? 105 : 158)),
    raised,
    impact,
  }
}

export function renderer(
  screen: HTMLElement,
  state: State,
  mask?: Mask,
  introElapsed?: () => number | undefined,
) {
  const heartCut = new Path2D(
    'M102 46 Q110 36 119 38 L128 55 140 47 128 32 140 25 151 38 157 32 170 44 163 57 174 95 180 95 Q175 54 187 18 L197 21 Q188 66 195 89 Q214 61 241 71 L238 85 Q205 79 211 98 Q232 120 233 139 Q264 152 280 147 L284 158 Q279 166 254 165 L269 202 Q320 240 298 332 Q290 387 219 357 L219 367 191 369 191 347 174 339 174 364 Q154 369 140 365 L137 314 Q117 297 117 282 Q70 248 106 170 L113 158 Q113 63 102 46 Z M146 135 L160 107 152 78 Q145 83 146 135 M181 148 Q181 119 205 138 Q189 140 181 148',
  )
  const stage = element(screen, 'div', 'heart-stage')
  const pose = element(stage, 'canvas', 'heart-puppet')
  pose.setAttribute('aria-hidden', 'true')
  const canvas = element(stage, 'canvas', 'heart-field')
  canvas.setAttribute('aria-label', 'Omega Genie · Shoot the eyes, then the heart')
  const backdrop = pose.getContext('2d')!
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
    'point',
    'egg',
    'teal',
    'moon',
    'grin',
    'genie',
    ...new Set(state.runners.map((r) => r.face ?? 'human')),
    'humanGlove',
    'orange',
    'slam',
    'hand',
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
    const url =
      k === 'genie'
        ? portrait(mask)
        : k === 'slam' || k === 'hand'
          ? portrait(mask, k)
          : import.meta.env.BASE_URL +
            'art/' +
            (prints.includes(k) ? 'omega/' : '') +
            k +
            (k === 'heart-model' ? '.png' : '.webp')
    images.set(k, preloadImage(url))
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
      const sideways = (s.action?.mode === 'backhand' || s.action?.mode === 'clap') && raised > 0
      const curl = Math.sin(beat + 0.6) * 13
      tendon(788 + 200 * side, 279, x, 310, -137 + curl, 63)
      tendon(800 + 123 * side, 344, x, 299, 134 - curl, 58)
      tendon(x, 290, fistX, fistY - 68, -82 + curl, 89)
      cut('crown', x, 300, 345, 318, side * (-0.68 + t * 0.2), side, 16)
      cut('anemone', x, 310, 294, 249, -side * t * 0.31, side, 10)
      cut('eclipse', x, 310, 266, 194 * (1 - split), side * 0.08, side, 10)
      if (split) cut('coil', x, 310, 258, 188 * split, side * 0.08, side, 7)
      const blink = reduced ? 1 : 1 - 0.87 * Math.max(0, Math.cos(beat / 3 + i * 0.51 + 1)) ** 70
      const lid = active(s, 'red') ? 0.08 : s.opened < 0 ? blink : Math.max(0.085, blink * (1 - split))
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
        Math.PI - side * (0.16 + raised * (sideways ? 1.6 : 0.72)),
        side,
        12,
      )
      if (sideways) cut('point', fistX - side * 92, fistY + 60, 134, 55, 0, side)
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
  function runner(r: Runner, s: State, tag: number, intro: number, elapsed: number) {
    const { x, y } = r
    const stride = reduced || r.jumping >= 0 ? 0 : r.move * Math.sin(s.tick * 0.38)
    ctx.save()
    ctx.translate(x, y)
    if (r.shove) cut('smoke', -Math.sign(r.shove) * 58, -44, 128, 66, 0, Math.sign(r.shove))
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
    const bob = reduced || !intro ? 0 : Math.sin((elapsed / 1000) * Math.PI * 3 - r.index * 0.45) * 10 * intro
    const top = y - 168 - 26 * intro + bob
    const size = 132 + 60 * intro
    strip('cream', x - 6, y - 112, tag, top + 20, 3 + 3 * intro)
    if (intro) tape('gold', tag, top, size + 6 * intro, 53 + 34 * intro)
    tape('black', tag, top, size, 53 + 26 * intro)
    label(r.name, tag, top - 8, 22 + 20 * intro, colors[r.index], size - 11)
    meter(
      tag - 53,
      top + 13 + 10 * intro,
      106,
      7,
      r.hp / s.c.runnerHealth,
      r.hp > 0.25 * s.c.runnerHealth ? 'gold' : 'ruby',
    )
    if (r.reload) {
      const reloadY = top - 42 - intro * 16
      tape('gold', tag, reloadY, 114, 31, -0.04)
      label('RELOAD', tag, reloadY - 1, 18, ink)
      meter(tag - 49, reloadY + 12, 98, 4, 1 - (r.reload - s.tick) / ticks(s.c.reloadSeconds), 'ruby')
    }
  }
  function laser(s: State, ray: Ray, firing: boolean, armed: boolean, locked: boolean, age = 0) {
    const { x, y, endX, endY, size: w } = ray
    const dx = endX - x,
      dy = endY - y,
      length = Math.hypot(dx, dy)
    if (ray.field) {
      ctx.save()
      ctx.globalAlpha = firing ? 0.9 * (1 - age) : locked ? 0.5 : 0.27
      cut('plasma', x, floor / 2, w, floor)
      cut('helix', x, floor / 2, w, floor)
      ctx.restore()
      return
    }
    const clock = reduced ? 0 : s.tick
    ctx.save()
    ctx.translate(x, y)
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
    cut('sun', x, y, size, size, clock * 0.04)
    cut('burst', x, y, size * 1.4, size * 1.4, -clock * 0.06)
    if (locked || firing) {
      cut('burst', endX, endY, size * 2.4, size * 2.4, clock * 0.055)
      if (firing) {
        cut('sun', endX, endY - 15, w * 1.4, w * 1.15)
        sparks(endX, endY, s.tick, 48, w * 1.2)
      }
    }
    ctx.restore()
  }
  function spells(s: State) {
    for (const r of s.runners) {
      const revived = puppet(s, r)
      if (revived) {
        strip('cream', r.x, 0, r.x, floor - 125, 3)
        cut('eclipse', r.x, floor - 90, 96, 119)
        cut(r.face ?? 'human', r.x, floor - 95, 66, 69, Math.PI)
      }
      if (revived || (r.hp && r.turretUntil > s.tick))
        cut('rifle', r.x, r.y - 49, 112, 39, 0, r.x < 800 ? -1 : 1)
    }
    const a = s.action
    if (a?.kind === 'special') cut('point', a.x, floor - 242, 181, 72, -Math.PI / 2)
    const p = s.spell
    if (!p) return
    const { id, x, target: r } = p,
      age = s.tick - p.at,
      wind = age < 0
    const t = reduced ? 0 : s.tick
    const k = clamp((s.tick - p.start) / Math.max(1, p.at - p.start), 0, 1)
    const side = x < 800 ? -1 : 1
    const locked = wind ? x : (r?.x ?? x)
    const body = wind ? floor : (r?.y ?? floor)
    const ghost = (fn: () => void, opacity = 0.52) => {
      ctx.save()
      ctx.globalAlpha = opacity
      fn()
      ctx.restore()
    }
    const gust = (ax: number, ay: number, bx: number, by: number) => {
      for (let i = 0; i < 6; i++) {
        const f = (i + (t % 24) / 24) / 6
        cut('smoke', ax + (bx - ax) * f, ay + (by - ay) * f, 113, 37, Math.atan2(by - ay, bx - ax))
      }
      cut('point', bx, by, 103, 46, Math.atan2(ay - by, ax - bx))
    }
    const cable = (ax: number, ay: number, bx: number, by: number) => {
      strip('teal', ax, ay, bx, by, 10)
      strip('cream', ax, ay, bx, by, 3)
    }
    if (id === 'mirror' || id === 'rewind') {
      for (const m of p.marks) {
        const startX = wind ? m.x : m.r.x
        const y = wind ? floor : m.r.y
        cable(startX, y - 60, m.to.x, m.to.y - 60)
        ghost(() => {
          cut('coil', m.to.x, m.to.y - 64, 136, 157, -t * 0.03)
          cut(m.r.face ?? 'human', m.to.x, m.to.y - 64, 90, 96, 0, -1)
        }, 0.7)
        if (wind) {
          cut('hand', m.x - 75, floor - 48, 83, 90, 0.18)
          cut('hand', m.x + 75, floor - 48, 83, 90, -0.18, -1)
          cut('point', m.x + (m.to.x - m.x) * k, floor - 125, 95, 39, 0, m.to.x > m.x ? -1 : 1)
        }
      }
    }
    if (id === 'sneeze' || id === 'inhale' || id === 'gravity') {
      const inhale = id === 'inhale' && age < 54
      cut('grin', 800, mouthY, 210 + k * 140, 116 + k * 50)
      for (let i = 0; i < 7; i++) {
        const at = 100 + i * 230
        if (id === 'gravity') gust(at, floor - 30, at, floor - 316)
        else if (id === 'sneeze') gust(at - 100 * side, floor - 100, at + 100 * side, floor - 100)
        else if (inhale) gust(at, floor - 30, 800, mouthY)
        else gust(800, mouthY, at, floor - 30)
      }
    }
    if (id === 'claw' || id === 'possess' || id === 'cannonball') {
      const y = body - 100 - (wind ? 215 * (1 - k) : 0)
      if (id === 'cannonball') {
        cut('grin', 800, mouthY, 294, 159)
        gust(locked, body - 50, 800, mouthY)
        if (!wind) gust(800, mouthY, p.aim, floor - 50)
      } else {
        cable(800, mouthY, locked, y)
        if (id === 'possess') cut('eye', locked, y - 30, 134, 75)
        else cut('coil', locked, y - 35, 115, 95)
        if (!wind && p.held) gust(locked, y, p.aim, y)
      }
      for (const d of [-1, 1])
        cut('hand', locked + d * (wind ? 116 - 55 * k : 46), y + 33, 92, 126, -d * 0.6, -d)
    }
    if (id === 'wall' || id === 'finger') {
      const wall = id === 'wall'
      cut(
        'point',
        x,
        wind ? 305 + k * 100 : floor - (wall ? 180 : 128),
        wall ? 390 : 300,
        wall ? 120 : 185,
        -Math.PI / 2,
      )
      if (wind) ghost(() => cut('smoke', x, floor - 18, wall ? 120 : 200, 42))
    }
    if (id === 'teeth') {
      for (let i = 0; i < 16; i++) {
        const tx = 50 + i * 100
        const d = Math.abs(tx - toothX(p, age))
        cut('dart', tx, floor + 15 - (wind ? 15 : Math.max(0, 1 - d / 140) * 55), 60, 112, Math.PI)
      }
      if (wind) cut('jaw', side < 0 ? 60 : 1540, floor - 82, 95, 143)
    }
    if (id === 'lightning') {
      const b = orb(p, Math.max(0, age))
      cut('burst', b.x, b.y, 115 * k, 111 * k, t * 0.05)
      cut('moon', b.x, b.y, 71 * k, 71 * k)
      sparks(b.x, b.y, s.tick, 14, 67)
    }
    if (id === 'mines')
      for (const ex of p.eggs) cut('egg', ex, floor - 34 - (wind ? (1 - k) * 286 : 0), 52, 68, t * 0.02)
    if (id === 'decoy')
      for (const ex of falseEyes(s)) {
        cut('coil', ex, targetY, 187 * k, 131 * k)
        cut('eye', ex, targetY, 155 * k, 102 * k, 0, -1)
      }
    if (id === 'lens') {
      cut('sun', x, 234, 166, 166)
      cut('coil', x, 360, 210, 130)
      cut('eye', x, 360, 165, 91)
      ghost(() => cut('plasma', x, 579, 230, 441), wind ? 0.22 : 0.72)
      if (!wind) sparks(x, floor - 36, s.tick, 18, 114)
    }
    if (id === 'red' || id === 'photo') {
      cut('black', 800, mouthY, 252, 158)
      cut('coil', 800, mouthY, 173, 153)
      cut('eye', 800, mouthY, 123, 79)
      if (id === 'photo') cut('star', 881, mouthY - 62, wind ? 64 * k : 151, wind ? 64 * k : 151)
      if (!wind && id === 'photo' && !reduced)
        ghost(() => cut('cream', 800, 450, 1600, 900), 0.4 * (1 - age / 15))
      if (id === 'red') ghost(() => cut('ruby', 800, 445, 1600, 720), wind ? 0.08 : 0.27)
    }
    if (id === 'debt' || id === 'parasite' || id === 'hostage') {
      const ex = id === 'hostage' ? hostageX(s) : 800
      cable(ex, targetY, locked, body - 76)
      cut(
        id === 'hostage' ? 'hand' : id === 'debt' ? 'gold' : 'jelly',
        locked + 40,
        body - 81,
        76 + p.spent * (id === 'debt' ? 2 : 0),
        84,
      )
      if (id === 'debt') cut('sun', locked + 40, body - 81, 33 + p.spent * 2, 33 + p.spent * 2)
    }
    if (id === 'stop') {
      ghost(() => cut('teal', 800, 450, width, 710), 0.16)
      cut('coil', 800, mouthY, 145, 146)
      cut('point', 800, mouthY, 98, 39, ((s.tick - p.at) * Math.PI * 2) / (3 * hz))
    }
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
      if (w.delay) continue
      const h = s.c.waveHeight
      for (let i = 3; i >= 0; i--)
        cut('sun', w.x - i * 23 * w.direction, floor - h / 2 + 4 * i, 58 - i * 6, h - i * 7, i)
      cut('spark', w.x, floor - h / 2, 43, h * 1.4)
    }
    if (a?.kind === 'blast' || a?.kind === 'locked' || a?.kind === 'sweeping') {
      for (const ray of rays(s, a))
        laser(
          s,
          ray,
          a.kind === 'sweeping',
          s.tick - a.start >= ticks(s.c.blastHoldSeconds),
          a.kind !== 'blast',
        )
    }
    for (const echo of s.repeat)
      if (s.tick >= echo.start) for (const ray of rays(s, echo)) laser(s, ray, false, true, true)
    for (const beam of s.beams)
      for (const ray of beam.rays) laser(s, ray, true, true, true, (s.tick - beam.at) / 18)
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
      if (!b.human && b.giant) {
        cut('sun', b.x, b.y, 101, 101)
        cut('burst', b.x, b.y, 111, 111)
        continue
      }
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
        if (b.mode === 'suppress')
          cut('smoke', b.x - b.vx * 0.08, b.y - b.vy * 0.08, 106, 46, Math.atan2(b.vy, b.vx))
        cut('sun', b.x, b.y, 36, 36)
        if (b.mode === 'seeking') cut('eye', b.x, b.y, 30, 22)
        if (b.held || active(s, 'stop')) cut('coil', b.x, b.y, 48, 45)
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
  let previousIntro: number | undefined
  const assets = [...images.values()]
  function draw() {
    const s = state
    const t = reduced ? 0 : Math.floor(s.tick / hz / 0.07) * 0.07
    const moving =
      s.action?.kind === 'slam' ||
      !!s.swipe ||
      !!s.follow ||
      s.tick - s.slam < 24 ||
      (s.opened >= 0 && s.tick - s.opened < 25)
    const key = [t, s.opened, s.action?.kind, active(s, 'red'), s.planted.length].join('/')
    // The intro animates only the foreground while the battle clock stays at zero.
    const elapsed = introElapsed?.()
    if (!s.tick && previous === key && previousIntro === elapsed) return
    previousIntro = elapsed
    if (moving || previous !== key) {
      ctx = backdrop
      ctx.clearRect(0, 0, width, height)
      terrain(t)
      monster(s, t)
      ctx = front
      previous = !moving && assets.every((img) => img.complete) ? key : ''
    }
    front.clearRect(0, 0, width, height)
    if (s.tick - s.hit < 6) sparks(s.impactX, targetY, s.tick, 16, 82)
    spells(s)
    bars(s)
    shots(s)
    // Keep name tags in the same left-to-right order when players share an eye.
    const live = s.runners.filter((r) => r.hp).sort((a, b) => a.x - b.x)
    const remaining = clamp((introMs - (elapsed ?? introMs)) / 550, 0, 1)
    const intro = reduced ? Number(remaining > 0) : remaining * remaining * (3 - 2 * remaining)
    const spacing = 138 + 66 * intro
    let next = spacing / 2
    live.forEach((r, i) => {
      const tag = clamp(r.x, next, width - spacing * (live.length - i - 0.5))
      runner(r, s, tag, intro, elapsed ?? 0)
      next = tag + spacing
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
