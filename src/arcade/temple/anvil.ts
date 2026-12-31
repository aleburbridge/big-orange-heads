import type { Course } from './course'
import { shatterTicks, type Frame } from './match'
import type { drawWorld } from './world'

type Context = CanvasRenderingContext2D
type Project = ReturnType<typeof drawWorld>

// Build the three iron steps in local pixels, with the origin at the foot.
function iron(c: Context) {
  function slab(x: number, y: number, w: number, h: number) {
    c.fillStyle = '#161822'
    c.fillRect(x - 0.6, y - 0.6, w + 1.2, h + 1.2)
    c.fillStyle = '#4d4a51'
    c.fillRect(x, y, w, h)
    c.fillStyle = '#302e38'
    c.fillRect(x + w - 2, y, 2, h)
    c.fillStyle = '#89848a'
    c.fillRect(x, y, w, 1)
    c.fillStyle = '#c2b7aa'
    c.fillRect(x, y, 2, 1)
    c.fillStyle = '#66636c'
    c.fillRect(x + 1, y + 1, w / 2, 1)
  }
  slab(-6, -3, 12, 3)
  slab(-5, -5, 10, 2)
  slab(-3, -10, 6, 5)
  slab(-5, -11, 10, 2)
  slab(-8, -16, 16, 5)
  c.fillStyle = '#a09ba0'
  c.fillRect(-7, -17, 14, 1)
  c.fillStyle = '#302e38'
  c.fillRect(1, -16, 1, 2)
  c.fillRect(0, -14, 1, 1)
}

export function drawAnvils(
  c: Context,
  project: Project,
  course: Course,
  f: Frame,
  reduced: boolean,
  front: boolean,
) {
  for (const drop of course.anvils) {
    const ahead = drop.z - f.distance
    const seconds = ahead / f.speed
    if (seconds > 1.5 || seconds < -0.55) continue
    const p = project(drop.lane, ahead)
    if (ahead <= 0) {
      if (!front || !f.shatter) continue
      // The host starts this timer on impact. It keeps running even when
      // the cat has stopped, and a reconnect sees only the remaining shards.
      const t = 1 - f.shatter / shatterTicks
      c.save()
      c.translate(p.x, p.y - p.scale * 0.4)
      c.scale(p.scale / 16, p.scale / 16)
      c.globalAlpha = 1 - t * t
      for (let i = 0; i < 22; i++) {
        const x = Math.cos(i * 7) * (5 + (reduced ? 0 : t * (20 + i)))
        const y = reduced ? -i % 8 : 46 * t * t - (22 + ((i * 13) % 50)) * t
        const w = i % 3 ? 2 + (i % 4) : 1.4
        c.fillStyle = i % 3 ? '#2a2630' : '#ffac18'
        c.fillRect(x, y, w, w)
        c.fillStyle = i % 3 ? '#98939c' : '#fff5ba'
        c.fillRect(x, y, w, w / 3)
      }
      c.restore()
      continue
    }
    const approach = 1 - seconds / 1.5
    if (!front) {
      const radius = p.scale * (0.15 + approach * 0.55)
      c.save()
      c.translate(p.x, p.y)
      c.scale(radius, radius * 0.46)
      c.beginPath()
      c.arc(0, 0, 1, 0, 2 * Math.PI)
      c.fillStyle = 'rgba(14, 8, 22, ' + (0.55 + approach * 0.4) + ')'
      c.fill()
      c.strokeStyle = '#ffad30'
      c.lineWidth = 0.075
      c.stroke()
      c.rotate(Math.PI / 4)
      c.fillStyle = '#ff6731'
      c.fillRect(-0.6, -0.1, 1.2, 0.2)
      c.fillRect(-0.1, -0.6, 0.2, 1.2)
      c.restore()
    }
    const foreground = seconds < 0.25
    if (front !== foreground) continue
    const fall = Math.max(0, 1 - seconds / 0.96)
    const height = 7.6 * (1 - fall * fall)
    c.save()
    c.translate(p.x, p.y - height * p.scale)
    c.scale(p.scale / 14, p.scale / 14)
    if (!reduced && fall > 0.35) {
      c.fillStyle = '#fff3d77a'
      for (const x of [-6, -2, 5]) c.fillRect(x, -16, 0.55, -fall * (x + 13))
    }
    iron(c)
    c.restore()
  }
}
