import { portrait, type Mask } from '../../genie/selection'
import { hud } from './hud'
import map from './boiler.json'
import { exit, solid, viewHeight, viewWidth, type Point } from './world'
import { endingTicks, guns, outcome, type Arena } from './match'
import { colors } from '../../colors'

export const asset = (name: string) => import.meta.env.BASE_URL + 'thing/' + name
export function renderer(canvas: HTMLCanvasElement, genieMask?: Mask) {
  const ctx = canvas.getContext('2d')!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function image(name: string) {
    const img = new Image()
    img.src = asset(name + '.webp')
    return img
  }
  const mask = new Image()
  mask.src = portrait(genieMask)
  const actors = image('actors'),
    tiles = image('tiles'),
    effects = image('effects'),
    objects = image('objects')
  const art = (i: number, x: number, y: number, w: number, h: number) => {
    if (objects.naturalWidth)
      ctx.drawImage(objects, (i % 5) * 180, Math.floor(i / 5) * 160, 180, 160, x, y, w, h)
  }
  const { part, text, panel, cursor, bar, brackets } = hud(ctx, image, reduced)
  const amber = '#ffce53',
    green = '#8bf5ae'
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
  // Anchors in the source sheet for cartridges, sprays and the muzzle flash.
  const pivots: Record<number, number[]> = {
    0: [72, 46],
    1: [88, 62],
    2: [90, 64],
    4: [28, 67],
    5: [26, 74],
    6: [8, 69],
    14: [21, 65],
  }
  function particles(s: Arena['state'], background: boolean) {
    if (!effects.naturalWidth) return
    for (const p of s.effects.sprites) {
      const { row, age, duration, size, angle } = p
      const body = row >= 10 && row <= 13
      if (background !== (body || row === 3 || (row < 3 && !p.gravity))) continue
      const progress = age / duration
      const [x, y] = pivots[row] ?? [96, body ? 124 : 72]
      let frame = Math.floor(progress * 12)
      ctx.save()
      ctx.translate(p.x * 50, p.y * 50)
      ctx.scale(size, Math.abs(size))
      ctx.globalAlpha = Math.min(1, (duration - age) / Math.min(30, duration * 0.45))
      if (row < 3) {
        frame = reduced ? 0 : (11 + (Math.round((angle * 11) / (2 * Math.PI)) % 11)) % 11
      } else if (body) {
        frame = reduced ? 11 : Math.min(11, Math.floor(age / 3))
      } else {
        ctx.rotate(angle)
        if (row === 3) {
          frame = Math.floor(Math.abs(p.x * 113)) % 12
          ctx.globalAlpha *= 0.8
          ctx.globalCompositeOperation = 'multiply'
        } else if (row === 14 || row === 7) {
          const flash = row === 14
          if (flash) frame = Math.floor(Math.abs(p.y * 113 + s.tick - age)) % 12
          const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 100)
          light.addColorStop(0, '#ffca4f')
          light.addColorStop(1, '#ff780000')
          ctx.globalAlpha *= (reduced ? 0.14 : 0.85) * (1 - progress)
          ctx.fillStyle = light
          ctx.fillRect(-100, -100, 200, 200)
        } else if (row === 8) ctx.globalAlpha *= 0.48 * (1 - progress)
        else if (row === 9) {
          ctx.rotate(Math.atan2(p.vy, p.vx) - angle)
          ctx.scale(1.7, 0.48)
        }
      }
      ctx.drawImage(effects, frame * 192, row * 144, 192, 144, -x, -y, 192, 144)
      ctx.restore()
    }
  }
  function result(s: Arena['state'], w: number, h: number) {
    const escape = s.winner === 'genie'
    const accent = escape ? green : amber
    const a = reduced ? 1 : Math.min(1, s.ending / 38)
    ctx.save()
    ctx.globalAlpha = a
    const shade = ctx.createRadialGradient(w / 2, h / 2, 65, w / 2, h / 2, w * 0.54)
    shade.addColorStop(0, '#0b0d120c')
    shade.addColorStop(1, '#07090cdd')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.globalAlpha = reduced ? 1 : Math.max(0, Math.min(1, (s.ending - 19) / 18))
    ctx.translate(w / 2, h / 2 + 100 + (1 - ctx.globalAlpha) * 22)
    panel(-344, 0, 688, 144)
    ctx.fillStyle = escape ? '#65c1ff' : '#c41010'
    ctx.fillRect(-344, 0, 688, 4)
    if (escape) part(0, 158, 465, 39, -279, 24, 558, 47)
    else if (s.hero.hp) part(480, 158, 272, 39, -163, 24, 326, 47)
    else text('GENIE DOWN', 0, 70, 61)
    text(
      (escape ? 'GENIE WINS' : 'HUMANS WIN') + (escape || !s.hero.hp ? ' - ' + outcome(s) : ''),
      0,
      115,
      26,
      accent,
      'center',
      650,
    )
    ctx.restore()
    if (!reduced && s.ending > endingTicks - 21) {
      ctx.fillStyle = 'rgba(10,12,16,' + (1 - (endingTicks - s.ending) / 21) + ')'
      ctx.fillRect(0, 0, w, h)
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
    // Reserve space for the original bottom strip without hiding the playfield.
    const barHeight = Math.round(Math.min((cw * 80) / 884, ch * 0.185))
    const scale = Math.min(cw / (viewWidth * 50), (ch - barHeight) / (viewHeight * 50))
    const w = cw / scale,
      h = (ch - barHeight) / scale,
      hero = s.hero,
      t = s.tick
    const left = Math.round(hero.x * 50 - w / 2),
      top = Math.round(hero.y * 50 - h / 2 - 43)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.fillStyle = '#141414'
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.translate(-left, -top)
    stage(left, top, w, h)
    particles(s, true)
    const bob = reduced ? 0 : Math.sin(t / 12) * 4
    for (const { x, y, gun } of s.pickups) {
      const px = x * 50,
        py = y * 50 - 31 + bob
      if (gun === -1) {
        art(22, px - 88, py - 78, 180, 160)
      } else {
        ctx.save()
        ctx.translate(px, py)
        // The weapon cells share a hand pivot. Center the pickup on the gun itself.
        const center = [54, 72, 58, 79, 85, 83][gun]
        brackets(0, 0, 132, 54, '#0a0a0a99')
        art(guns[gun].cell, -center * 0.83, -63, 150, 133)
        ctx.restore()
      }
    }
    if (!s.hasKey) {
      const x = s.key.x * 50,
        y = s.key.y * 50 - 38 + bob
      brackets(x, y, 68, 64, '#ffb82088')
      art(21, x - 87, y - 80, 180, 160)
    }
    ctx.strokeStyle = s.hasKey ? green : '#e79f5c'
    ctx.lineWidth = 5
    ctx.strokeRect(exit.x * 50 - 47, exit.y * 50 - 145, 94, 144)
    if (s.winner === 'genie') {
      ctx.fillStyle = 'rgba(139,245,174,' + Math.min(0.65, s.ending / 48) + ')'
      ctx.fillRect(exit.x * 50 - 46, exit.y * 50 - 144, 92, 143)
    }
    const labels: { x: number; y: number; w: number }[] = []
    for (const p of [hero, ...s.zombies]) {
      if (p.back || !p.hp) continue
      const x = Math.round(p.x * 50),
        y = Math.round(p.y * 50)
      const { ax, ay, move } = p.control
      const aiming = p.genie && Math.hypot(ax, ay) > 0.2
      const dir = aiming && ax ? Math.sign(ax) : p.face
      const row = (p.genie ? 0 : 3) + (!p.grounded ? 2 : move ? 1 : 0)
      const col = p.grounded ? Math.floor(t / (move ? 5 : 11)) % 8 : p.vy < 0 ? 1 : 4
      ctx.save()
      ctx.translate(x, y)
      if (p.genie && s.winner === 'genie') {
        const progress = Math.min(1, s.ending / 34)
        ctx.globalAlpha = 1 - progress
        if (!reduced) {
          ctx.translate((exit.x * 50 - x) * progress, (exit.y * 50 - y) * progress)
          ctx.scale(1 - progress * 0.32, 1 - progress * 0.32)
        }
      }
      ctx.scale(dir, 1)
      if (p.hurt > t + s.ending && !reduced) ctx.filter = 'brightness(2.2)'
      if (actors.naturalWidth) {
        // Keep the original gait and place the mask at the neck in each pose.
        if (p.genie && mask.naturalWidth) {
          const neck = row === 2 ? 54 : 57
          ctx.drawImage(
            actors,
            col * 128,
            row * 128 + neck,
            128,
            128 - neck,
            -64,
            neck - 110,
            128,
            128 - neck,
          )
          const offset = row === 0 ? -7 : row === 1 ? 0 : 4
          const width = (48 * mask.naturalWidth) / mask.naturalHeight
          ctx.drawImage(mask, offset - width / 2, neck - 153, width, 48)
        } else ctx.drawImage(actors, col * 128, row * 128, 128, 128, -64, -110, 128, 128)
      }
      if (p.genie) {
        ctx.translate(0, -44)
        if (aiming) ctx.rotate(Math.atan2(ay, ax * dir))
        const weapon = guns[s.gun]
        const recoil = !reduced && s.fireAt - t - s.ending > weapon.cooldown - 4 ? 4 : 0
        art(weapon.cell, -23 - recoil, -63, 165, 147)
        if (aiming && !s.winner) cursor(t + weapon.cooldown - s.fireAt)
      }
      ctx.restore()
      if (s.winner) continue
      const badge = p.genie ? green : colors[p.index]
      const title = p.genie ? 'GENIE' : p.index + 1 + '  ' + p.name.slice(0, 11)
      ctx.font = '21px "Arena HUD", "DM Sans Variable", sans-serif'
      const bw = ctx.measureText(title.toUpperCase()).width + 26
      const lx = Math.max(left + bw / 2 + 4, Math.min(left + w - bw / 2 - 4, x))
      let ly = Math.max(top + 5, y - 126)
      while (labels.some((l) => Math.abs(l.x - lx) < (bw + l.w) / 2 && Math.abs(l.y - ly) < 30))
        ly = ly - 31 < top + 5 ? Math.max(y + 6, ...labels.map((l) => l.y + 31)) : ly - 31
      labels.push({ x: lx, y: ly, w: bw })
      panel(lx - bw / 2, ly, bw, 28)
      ctx.fillStyle = badge
      ctx.fillRect(lx - bw / 2, ly, 5, 28)
      text(title, lx + 2, ly + 21, 21, badge)
      if (!p.genie && p.nextHit > t) {
        ctx.fillStyle = '#e25245'
        ctx.fillRect(x - 15, y - 96, 30, 3)
      }
    }
    if (!s.winner)
      for (const b of s.bullets) {
        ctx.strokeStyle = amber
        ctx.lineWidth = b.gun === 5 ? 14 : 4
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(b.x * 50, b.y * 50)
        ctx.lineTo(b.x * 50 - b.vx * 0.42, b.y * 50 - b.vy * 0.42)
        ctx.stroke()
      }
    particles(s, false)
    ctx.restore()
    const shaft = s.hasKey && hero.y < 56
    bar(s, shaft, cw, ch, barHeight)
    if (s.winner) return result(s, w, ch / scale)
    // Keep the objective bearing visible even when the door is several screens away.
    const target: Point = shaft ? { x: 75, y: 58 } : s.hasKey ? exit : s.key,
      dx = (target.x - hero.x) * 50,
      dy = (target.y - hero.y) * 50
    const k = Math.min(1, (w / 2 - 62) / Math.abs(dx), (h / 2 - 55) / Math.abs(dy))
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
  }
}
