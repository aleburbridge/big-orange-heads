import map from './boiler.json'
import { exit, solid, viewHeight, viewWidth, type Point } from './world'
import { guns, type Arena } from './match'
import { colors } from '../../colors'

export const asset = (name: string) => import.meta.env.BASE_URL + 'thing/' + name
export function renderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function image(name: string) {
    const img = new Image()
    img.src = asset(name + '.webp')
    return img
  }
  const actors = image('actors'),
    tiles = image('tiles'),
    objects = image('objects')
  const art = (i: number, x: number, y: number, w: number, h: number) => {
    if (objects.naturalWidth)
      ctx.drawImage(objects, (i % 5) * 180, Math.floor(i / 5) * 160, 180, 160, x, y, w, h)
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    fill = '#fff9ea',
    align: CanvasTextAlign = 'center',
  ) {
    ctx.textAlign = align
    ctx.font = 'bold ' + size + 'px "DM Sans Variable", sans-serif'
    ctx.fillStyle = fill
    ctx.fillText(s, x, y)
  }
  function plaque(x: number, y: number, w: number, h: number, fill = '#101417ef') {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(x + 6, y)
    ctx.lineTo(x + w, y)
    ctx.lineTo(x + w - 3, y + h - 6)
    ctx.lineTo(x + w - 10, y + h)
    ctx.lineTo(x, y + h)
    ctx.closePath()
    ctx.fill()
  }
  function ring(x: number, y: number, r: number, color: string) {
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  const amber = '#ffce53',
    green = '#8bf5ae'
  function drawMap(s: Arena['state'], w: number, h: number) {
    const obj = s.hasKey ? exit : s.key
    const x = w - 190,
      y = h - 188
    plaque(x - 12, y - 12, 185, 184)
    ctx.fillStyle = '#707878'
    for (const [l, t, a, b] of map.rects) ctx.fillRect(x + l * 2, y + t * 2, a * 2, b * 2)
    ring(x + obj.x * 2, y + obj.y * 2 - 2, 6, s.hasKey ? green : amber)
    ctx.fillStyle = green
    ctx.fillRect(x + s.hero.x * 2 - 4, y + s.hero.y * 2 - 6, 8, 8)
  }
  function stage(x0: number, y0: number, w: number, h: number) {
    if (!tiles.naturalWidth) return
    for (let y = Math.max(0, Math.floor(y0 / 50)); y < Math.min(79, (y0 + h) / 50); y++)
      for (let x = Math.max(0, Math.floor(x0 / 50)); x < Math.min(80, (x0 + w) / 50); x++) {
        let t = map.tiles[y * 80 + x]
        if ((t === 15 || t === 16) && y !== 72) t = 9
        ctx.drawImage(tiles, (t % 10) * 50, Math.floor(t / 10) * 50, 50, 50, x * 50, y * 50, 50.25, 50.25)
        if (!solid(x, y)) {
          ctx.fillStyle = 'rgba(7,15,24,.47)'
          ctx.fillRect(x * 50, y * 50, 50, 50)
        } else if (!solid(x, y - 1)) {
          ctx.fillStyle = '#cbc6b5'
          ctx.fillRect(x * 50, y * 50, 50, 3)
        }
      }
  }
  return (s: Arena['state']) => {
    const ratio = Math.min(devicePixelRatio, 2),
      cw = Math.round(canvas.clientWidth * ratio),
      ch = Math.round(canvas.clientHeight * ratio)
    if (cw <= 0 || ch <= 0) return
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    const scale = Math.min(cw / (viewWidth * 50), ch / (viewHeight * 50))
    const w = cw / scale,
      h = ch / scale,
      hero = s.hero,
      t = s.tick
    const left = Math.round(hero.x * 50 - w / 2),
      top = Math.round(hero.y * 50 - h / 2 - 43)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.fillStyle = '#101319'
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.translate(-left, -top)
    stage(left, top, w, h)
    const bob = reduced ? 0 : Math.sin(t / 12) * 4
    for (const { x, y, gun } of s.pickups) {
      const px = x * 50,
        py = y * 50 - 31 + bob
      if (gun === -1) {
        art(22, px - 88, py - 78, 180, 160)
      } else {
        ctx.save()
        ctx.translate(px, py)
        plaque(-58, -25, 116, 50, '#171b20c9')
        ctx.fillStyle = amber
        ctx.fillRect(-53, 21, 106, 3)
        art(guns[gun].cell, -67, -59, 150, 133)
        ctx.restore()
      }
    }
    if (!s.hasKey) {
      const x = s.key.x * 50,
        y = s.key.y * 50 - 38 + bob
      ring(x, y, 38, amber)
      art(21, x - 87, y - 80, 180, 160)
    }
    ctx.strokeStyle = s.hasKey ? green : '#e79f5c'
    ctx.lineWidth = 5
    ctx.strokeRect(exit.x * 50 - 47, exit.y * 50 - 145, 94, 144)
    const labels: { x: number; y: number; w: number }[] = []
    for (const p of [hero, ...s.zombies]) {
      if (p.back) continue
      const x = Math.round(p.x * 50),
        y = Math.round(p.y * 50)
      const { ax, ay, move } = p.control
      const aiming = p.genie && Math.hypot(ax, ay) > 0.2
      const dir = aiming && ax ? Math.sign(ax) : p.face
      const row = (p.genie ? 0 : 3) + (!p.grounded ? 2 : move ? 1 : 0)
      const col = p.grounded ? Math.floor(t / (move ? 5 : 11)) % 8 : p.vy < 0 ? 1 : 4
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(dir, 1)
      if (p.hurt > t && !reduced) ctx.filter = 'brightness(2.2)'
      if (actors.naturalWidth) ctx.drawImage(actors, col * 128, row * 128, 128, 128, -64, -110, 128, 128)
      if (p.genie) {
        ctx.translate(0, -44)
        if (aiming) ctx.rotate(Math.atan2(ay, ax * dir))
        const weapon = guns[s.gun]
        const width = [50, 86, 60, 108, 115, 104][s.gun]
        const recoil = !reduced && s.fireAt - t > weapon.cooldown - 4 ? 4 : 0
        art(weapon.cell, -23 - recoil, -63, 165, 147)
        if (recoil) art(25, width - 22, -28, 92, 82)
        if (aiming) ring(148, 0, 8, amber)
      }
      ctx.restore()
      const badge = p.genie ? green : colors[p.index]
      const title = p.genie ? 'GENIE' : p.index + 1 + '  ' + p.name.slice(0, 11)
      ctx.font = 'bold 19px "DM Sans Variable", sans-serif'
      const bw = ctx.measureText(title).width + 25
      const lx = Math.max(left + bw / 2 + 4, Math.min(left + w - bw / 2 - 4, x))
      let ly = Math.max(top + 107, y - 126)
      while (labels.some((l) => Math.abs(l.x - lx) < (bw + l.w) / 2 && Math.abs(l.y - ly) < 30))
        ly = ly - 31 < top + 105 ? Math.max(y + 6, ...labels.map((l) => l.y + 31)) : ly - 31
      labels.push({ x: lx, y: ly, w: bw })
      plaque(lx - bw / 2, ly, bw, 28, badge)
      text(title, lx, ly + 21, 19, '#13171a')
      if (!p.genie && p.nextHit > t) {
        ctx.fillStyle = '#e25245'
        ctx.fillRect(x - 15, y - 96, 30, 3)
      }
    }
    for (const b of s.bullets) {
      ctx.strokeStyle = amber
      ctx.lineWidth = b.gun === 5 ? 14 : 4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(b.x * 50, b.y * 50)
      ctx.lineTo(b.x * 50 - b.vx * 0.42, b.y * 50 - b.vy * 0.42)
      ctx.stroke()
    }
    for (const b of s.bursts) {
      ctx.globalAlpha = 1 - b.age / 14
      ring(b.x * 50, b.y * 50, b.size * (reduced ? 24 : 5 + 3 * b.age), b.color)
    }
    ctx.restore()
    // Keep the objective bearing visible even when the door is several screens away.
    const shaft = s.hasKey && hero.y < 56
    const target: Point = shaft ? { x: 75, y: 58 } : s.hasKey ? exit : s.key,
      dx = (target.x - hero.x) * 50,
      dy = (target.y - hero.y) * 50
    const k = Math.min(1, (w / 2 - 62) / Math.abs(dx), (h / 2 - 130) / Math.abs(dy))
    if (k < 1) {
      ctx.save()
      ctx.translate(w / 2 + dx * k, h / 2 + dy * k)
      ctx.rotate(Math.atan2(dy, dx))
      ctx.beginPath()
      ctx.moveTo(22, 0)
      ctx.lineTo(-14, -18)
      ctx.lineTo(-6, 0)
      ctx.lineTo(-14, 18)
      ctx.closePath()
      ctx.strokeStyle = '#181818'
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.fillStyle = s.hasKey ? green : amber
      ctx.fill()
      ctx.restore()
    }
    plaque(20, 18, 370, 86)
    text('HP  ' + Math.ceil(hero.hp) + ' / ' + s.health, 40, 54, 27, green, 'left')
    ctx.fillStyle = '#364244'
    ctx.fillRect(40, 69, 320, 13)
    ctx.fillStyle = hero.hp < s.health * 0.3 ? '#ff655c' : green
    ctx.fillRect(40, 69, (320 * hero.hp) / s.health, 13)
    plaque(w - 390, 18, 370, 86)
    text(guns[s.gun].name, w - 360, 69, 28, '#fff9ea', 'left')
    text(s.gun ? String(s.ammo) : '∞', w - 54, 72, 36, amber, 'right')
    const time = Math.ceil((s.deadline - t) / 60)
    plaque(w / 2 - 202, 18, 404, 65)
    text(
      Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0'),
      w / 2 - 139,
      63,
      34,
      time <= 10 ? '#ff655c' : 'white',
    )
    text(
      shaft ? 'DROP DOWN RIGHT' : s.hasKey ? 'REACH THE EXIT' : 'FIND THE KEYCARD',
      w / 2 + 50,
      61,
      26,
      s.hasKey ? green : amber,
    )
    drawMap(s, w, h)
  }
}
