import { blocks, drawBlock } from './blocks'
import { anvilShadow, texture } from './art'
import { hz, shatterTicks, warningTicks, type Frame } from './match'
import type { drawWorld } from './world'

type Context = CanvasRenderingContext2D
type Project = ReturnType<typeof drawWorld>

export function drawAnvils(
  c: Context,
  project: Project,
  f: Frame,
  reduced: boolean,
  front: boolean,
  camera = f.distance,
) {
  const drop = f.anvil
  if (drop) {
    const remaining = drop.impact - f.tick
    const seconds = remaining / hz
    if (remaining > warningTicks || remaining < -shatterTicks) return
    // The camera can still be gliding toward a respawn. Aim from the
    // runner's landing point and count only ticks they can actually run.
    const ticks = Math.max(0, remaining - (f.recovering ?? 0))
    const ahead = (f.shatterAt ?? f.distance + (ticks * f.speed) / hz) - camera
    if (remaining <= 0) {
      if (!front || !f.shatter) return
      const p = project(drop.lane, ahead)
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
      return
    }
    const approach = 1 - remaining / warningTicks
    if (!front) {
      const p = project(drop.lane, ahead)
      const radius = p.scale * (0.5 + approach * 0.53)
      c.save()
      c.translate(p.x, p.y)
      c.scale(radius, radius * 0.51)
      c.imageSmoothingEnabled = true
      c.globalAlpha = 0.32 + approach * 0.29
      c.drawImage(anvilShadow(), -1, -1, 2, 2)
      c.restore()
    }
    const foreground = seconds < 0.25
    if (front !== foreground) return
    // Rotate the falling block about its vertical axis. Looking up from
    // the bridge exposes its underside until it passes below the eye.
    const height = 9.45 * (1 - approach * approach)
    const yaw = Math.PI * (reduced ? 0.36 : approach * 0.84 - 0.15)
    const size = 8 / 7
    drawBlock(
      c,
      blocks.anvil,
      (x, y, z) => project(drop.lane, ahead - z * size, height + y * size, x * size),
      yaw,
    )
  }
}
