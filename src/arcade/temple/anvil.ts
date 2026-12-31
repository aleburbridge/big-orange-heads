import block from '../../../assets/temple/26.2/models/block/anvil.json'
import template from '../../../assets/temple/26.2/models/block/template_anvil.json'
import { texture } from './art'
import type { Course } from './course'
import { shatterTicks, type Frame } from './match'
import type { drawWorld } from './world'

type Context = CanvasRenderingContext2D
type Project = ReturnType<typeof drawWorld>

// The supplied anvil inherits its cuboids and face UVs from template_anvil.
// Project the west, south and upper faces with a fixed three-quarter camera.
const materials = { ...template.textures, ...block.textures }
type Face = { texture: string; uv: number[]; rotation?: number }

function iron(c: Context) {
  function face(f: Face, x: number, y: number, z: number, dx: number, dy: number, dz: number, shade: number) {
    const id = f.texture.slice(1) as keyof typeof materials
    const source = texture(materials[id].split('/').pop()!)
    const [u, v, right, bottom] = f.uv
    c.save()
    c.translate((x - 8) * 0.36 + (z - 8) * 0.93, (z - 8) * 0.13 - (x - 8) * 0.33 - y * 0.94)
    if (dy === 0) c.transform(0.36 * dx, -0.33 * dx, 0.93 * dz, 0.13 * dz, 0, 0)
    else c.transform(0.36 * dx + 0.93 * dz, -0.33 * dx + 0.13 * dz, 0, dy * 0.94, 0, 0)
    c.translate(0.5, 0.5)
    c.rotate(((f.rotation ?? 0) * Math.PI) / 180)
    c.drawImage(source, u, v, right - u, bottom - v, -0.5, -0.5, 1, 1)
    c.fillStyle = shade > 0 ? 'rgba(255,234,195,' + shade + ')' : 'rgba(9,6,22,' + -shade + ')'
    c.fillRect(-0.5, -0.5, 1, 1)
    c.restore()
  }
  for (const {
    from: [x, y, z],
    to: [x1, y1, z1],
    faces,
  } of template.elements) {
    face(faces.west, x, y1, z, 0, y1 - y, z1 - z, -0.08)
    face(faces.south, x, y1, z1, x1 - x, y1 - y, 0, -0.4)
    if (faces.up) face(faces.up, x, y1, z, x1 - x, 0, z1 - z, 0.25)
  }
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
        if (i % 3) c.drawImage(texture('anvil'), i % 12, (i * 7) % 12, 4, 4, x, y, w, w)
        else {
          c.fillStyle = '#ffac18'
          c.fillRect(x, y, w, w)
        }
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
