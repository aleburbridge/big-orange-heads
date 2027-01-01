import { portrait } from '../../genie/selection'
import { blastRadius, blastTicks, bombFuse, halfHeight, hz } from './physics'
import type { Character, Field, Point } from './types'
import { respawnTicks, twistRules } from './wishes'

const width = 1920,
  height = 1080
const blue = '#9beaff',
  gold = '#ffdb66',
  white = '#fff'
// Each scene owns three 80px rows of tiles.png. Record the source size
// and height of the walking surface below the top of the grass or trim.
const scenes = ['canopy', 'keep', 'ruins', 'arches', 'reef', 'orbit']
// prettier-ignore
const ledges = [
  [[214, 60, 2], [214, 60, 2], [632, 68, 14]],
  [[254, 60, 0], [244, 70, 2], [684, 70, 2]],
  [[208, 38, 0], [286, 42, 0], [668, 44, 0]],
  [[198, 48, 8], [198, 48, 8], [1504, 62, 8]],
  [[212, 30, 6], [446, 30, 6], [1124, 30, 6]],
  [[252, 46, 0], [280, 42, 0], [480, 44, 0]],
]

export function display(canvas: HTMLCanvasElement, twist = 'classic') {
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext?.('2d')
  if (!context) return { draw(_field: Field) {}, stop() {} }
  const ctx = context
  const throwCooldown = hz * twistRules(twist).cooldown
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const images = new Map<string, HTMLImageElement>()
  let lastScore = 0,
    scored = -hz
  function image(name: string, url = import.meta.env.BASE_URL + 'geen/' + name + '.png') {
    let img = images.get(url)
    if (!img) {
      img = new Image()
      img.src = url
      images.set(url, img)
    }
    return img.naturalWidth ? img : undefined
  }
  // A knockout or blast can be over before its first request completes.
  for (const name of ['guard', 'shatter', 'bombs', 'burst']) image(name)

  function put(name: string, x: number, y: number, w: number, h: number) {
    const img = image(name)
    if (img) ctx.drawImage(img, x, y, w, h)
  }
  function cell(
    name: string,
    col: number,
    row: number,
    w: number,
    h: number,
    x: number,
    y: number,
    dw = w,
    dh = h,
  ) {
    const img = image(name)
    if (img) ctx.drawImage(img, col * w, row * h, w, h, x, y, dw, dh)
  }
  function text(label: string, x: number, y: number, size: number, color = white, limit = 240) {
    ctx.font = '900 ' + size + 'px system-ui, sans-serif'
    ctx.lineWidth = Math.ceil(size * 0.23)
    ctx.strokeStyle = '#110e24'
    ctx.fillStyle = color
    ctx.strokeText(label, x, y, limit)
    ctx.fillText(label, x, y, limit)
  }

  function scenery({ arena, players }: Field, u: number) {
    const scene = players.length - 3
    ctx.fillStyle = '#0e0d22'
    ctx.fillRect(0, 0, width, height)
    put(scenes[scene], 0, 0, width, height)
    const tiles = image('tiles')
    if (!tiles) return
    for (const [i, platform] of arena.platforms.entries()) {
      const variant = !i ? 2 : platform.w >= 4.5 ? 1 : 0
      const [w, h, lip] = ledges[scene][variant]
      const y = (scene * 3 + variant) * 80
      const repeats = i ? 1 : Math.max(1, Math.round((platform.w * 44) / w))
      const size = (platform.w * u) / repeats
      const depth = i ? (Math.max(30, h * 0.86) * u) / 44 : platform.h * u
      for (let j = 0; j < repeats; j++)
        ctx.drawImage(
          tiles,
          0,
          y,
          w,
          h,
          Math.round(platform.x * u + j * size),
          Math.round(platform.y * u - (lip * depth) / h),
          Math.ceil(size),
          Math.round(depth),
        )
    }
  }

  function nest({ arena: { hive }, tick, score, goal }: Field, u: number) {
    if (lastScore !== score) {
      scored = tick
      lastScore = score
    }
    const x = (hive.x + hive.w / 2) * u,
      y = hive.y * u,
      w = hive.w * u,
      h = hive.h * u
    put('hive', x - w / 2, y, w, h)
    text('HIVE', x, y + 0.22 * h, Math.round(h * 0.21), white, w * 0.7)
    const rows = Math.ceil(Math.sqrt(goal * 0.6))
    const cols = Math.ceil(goal / rows)
    const step = Math.min((w * 0.78) / cols, (h * 0.56) / rows, u * 0.86)
    for (let i = 0; i < goal; i++) {
      const row = Math.floor(i / cols)
      const count = Math.min(cols, goal - row * cols)
      const cx = x + ((i % cols) - (count - 1) / 2) * step
      const cy = y + 0.61 * h + (row - (rows - 1) / 2) * step
      put('hole', cx - step * 0.48, cy - step * 0.45, step * 0.96, step * 0.9)
      if (i < score) {
        const pop = !reduced && i === score - 1 ? Math.max(0, 1 - (tick - scored) / 14) : 0
        const d = step * (0.8 + pop * 0.8)
        put('berry', cx - d / 2, cy - d * 0.46, d, d * 0.92)
      }
    }
  }

  function hud({ players, score, goal }: Field) {
    const queen = players.find((p) => p.genie)!
    const mask = image('genie', portrait(queen.mask))
    if (mask) {
      ctx.imageSmoothingEnabled = true
      const ratio = Math.min(94 / mask.width, 86 / mask.height)
      ctx.drawImage(
        mask,
        62 - (mask.width * ratio) / 2,
        56 - (mask.height * ratio) / 2,
        mask.width * ratio,
        mask.height * ratio,
      )
      ctx.imageSmoothingEnabled = false
    }
    ctx.textAlign = 'left'
    text(queen.name, 116, 33, 34, gold, 264)
    text('FLIGHT', 116, 75, 23)
    cell('flight', 0, 0, 201, 77, 208, 54, 114, 44)
    const meter = image('flight')
    if (meter && queen.flight > 0)
      ctx.drawImage(meter, 0, 77, 201 * queen.flight, 77, 208, 54, 114 * queen.flight, 44)
    const alive = players.filter((p) => !p.genie && !p.out).length
    cell('workers', 0, 0, 36, 48, width - 385, -4, 72, 96)
    text(alive + ' / ' + (players.length - 1), width - 305, 54, 42, blue, 109)
    put('berry', width - 167, 31, 50, 46)
    text(score + ' / ' + goal, width - 107, 54, 42, white, 95)
    ctx.textAlign = 'center'
  }

  function worker(p: Character, skin: number, tick: number) {
    ctx.scale(p.size * p.facing, p.size)
    const moving = Math.abs(p.vx) > 0.25
    const pose = !p.grounded || (!p.carrying && p.cooldown > throwCooldown - 8) ? 4 : moving ? 2 : 0
    const frame = reduced
      ? 0
      : pose === 4
        ? Math.max(0, Math.min(12, Math.round((p.vy + 14) / 2)))
        : pose === 2
          ? Math.floor(tick * 0.3) % 10
          : Math.floor(tick * 0.16) % 18
    cell('workers', frame, skin * 6 + pose + Number(p.carrying), 36, 48, -18, -29)
    if (p.protection) {
      put('guard', 11, -18, 8, 36)
      ctx.scale(-1, 1)
      put('guard', 11, -18, 8, 36)
    }
  }

  function queen(p: Character, tick: number) {
    if (p.dash) {
      ctx.rotate(Math.atan2(p.dashY, p.dashX))
      cell('queens', reduced ? 0 : Math.floor(tick / 3) % 6, 4, 96, 56, -52, -23)
      return
    }
    ctx.scale(p.facing, 1)
    const y = p.grounded ? Math.round(halfHeight(p) * 22) - 52 : -31
    if (!p.grounded) {
      const flying = Math.abs(p.vx) > 0.25
      cell('queens', reduced || !p.flight ? 0 : Math.floor(tick / 3) % 3, 3, 96, 56, -52, y)
      cell('queens', !flying ? 0 : reduced ? 1 : 1 + (Math.floor(tick / 5) % 3), 2, 96, 56, -52, y)
    } else {
      const running = Math.abs(p.vx) > 0.25
      const pose = reduced ? 0 : Math.floor(tick * (running ? 0.33 : 0.2)) % (running ? 12 : 20)
      cell('queens', pose, Number(running), 96, 56, -52, y)
    }
  }

  function draw(field: Field) {
    const { arena, tick, players } = field
    const u = width / arena.width
    ctx.imageSmoothingEnabled = false
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    scenery(field, u)
    nest(field, u)
    hud(field)
    // The side exits are connected. Draw a second copy while any part of
    // the sprite crosses the seam, but label the player only once.
    function at(p: Point, r: number, draw: () => void) {
      const x = Math.round(p.x * u),
        y = Math.round(p.y * u)
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(u / 22, u / 22)
      ctx.save()
      draw()
      ctx.restore()
      if (p.x < r || p.x > arena.width - r) {
        ctx.translate((p.x < r ? 1 : -1) * arena.width * 22, 0)
        draw()
      }
      ctx.restore()
    }
    for (const b of field.berries) if (!b.carrier) at(b, 0.3, () => put('berry', -6, -6, 13, 12))
    for (const b of field.bombs)
      at(b, 0.45, () => {
        const i = reduced ? 4 : Math.floor((bombFuse - b.fuse) / 3) % 10
        cell('bombs', i, 0, 32, 32, -11, -11, 22, 22)
      })
    for (const b of field.blasts)
      at(b, blastRadius, () => {
        const radius = blastRadius * 22
        const frame = reduced ? 2 : Math.floor((8 * b.age) / blastTicks)
        for (let j = 0; j < 2; j++) {
          cell('burst', frame, 0, 64, 100, -radius, -radius, radius, 2 * radius)
          ctx.scale(-1, 1)
        }
      })

    const workers = players.filter((p) => !p.genie)

    for (const [index, p] of workers.entries()) {
      if (p.out) {
        const frame = Math.floor((respawnTicks(players.length, hz) - p.out) / 2)
        if (!reduced && frame < 18) at(p, 2, () => cell('shatter', frame, 0, 96, 96, -48, -48))
      } else {
        at(p, 1, () => worker(p, index % 5, tick + index * 7))
      }
    }
    const genie = players.find((p) => p.genie)!
    at(genie, 2.5, () => queen(genie, tick))
    names(genie, workers, arena.workers, u)
  }

  // Keep a single label at a wrapped edge. Reserve the HUD corners and
  // alternate above and below when Workers share a landing.
  function names(genie: Character, workers: Character[], spawns: Point[], u: number) {
    const used = [
      { x: 185, y: 52, rx: 185, ry: 52 },
      { x: width - 195, y: 52, rx: 195, ry: 52 },
    ]
    const cast = [genie, ...workers]
    for (const p of cast) {
      if (!p.out)
        used.push({
          x: p.x * u,
          y: p.y * u,
          rx: (p.genie ? 0.7 : 0.4) * u * p.size,
          ry: (p.genie ? 1 : p.carrying ? 1.1 : 0.7) * u * p.size,
        })
    }
    for (const [index, p] of cast.entries()) {
      const pos = p.out ? spawns[index - 1] : p
      const label = p.name + (p.out ? '  ' + Math.ceil(p.out / hz) + 's' : '')
      ctx.font = '900 28px system-ui, sans-serif'
      const rx = Math.min(80, ctx.measureText(label).width / 2) + 6
      const x = Math.min(width - rx, Math.max(rx, pos.x * u))
      const center = pos.y * u
      const above = center - (p.genie ? 1.36 : (0.9 + Number(p.carrying) * 0.34) * p.size) * u - 16
      const below = center + (p.genie ? 1.4 : 0.85 * p.size) * u + 16
      let y = above
      for (let n = 0; n < 20; n++) {
        const offset = Math.floor(n / 2) * 36
        y = n % 2 ? below + offset : above - offset
        if (
          y >= 20 &&
          y <= height - 20 &&
          used.every((b) => Math.abs(x - b.x) >= rx + b.rx || Math.abs(y - b.y) >= 18 + b.ry)
        )
          break
      }
      used.push({ x, y, rx, ry: 18 })
      text(label, x, y, 28, p.genie ? gold : p.out ? blue : white, 160)
    }
  }
  return {
    draw,
    stop() {
      images.clear()
    },
  }
}
