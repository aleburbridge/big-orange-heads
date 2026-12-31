import { texture } from './art'
import type { View } from './world'
import { texels } from './worldTextures'

// Draw from the inlet on the left to the spill on the right. Mirroring this
// local space reverses the flow on alternating crossings, including its UVs.
export function drawStream(view: View, row: number, half: number, river: number) {
  const { c, scene, lens, tex, time, step, cube, flame } = view
  const direction = Math.floor(row / 44) % 2 ? -1 : 1
  const near = row - scene.distance - 0.5
  const far = near + 2
  const lip = half + 1
  const eye = direction * lens.eye
  const ceiling = 7.8
  const fall = tex.fall(time)
  const across = tex.stream(time)

  // The stream emerges under a stone overhang and lands on an extension
  // of the bridge. Nothing hangs over a playable lane.
  const side = -direction
  cube(side * (half + 0.5), near + 1, 0, 1, 2, 1, true)
  cube(side * (half + 1.9), near + 1, ceiling + 4, 4.2, 3, 4, true)
  cube(side * (half + 2.4), near + 1, ceiling, 2.8, 2, 1, true)

  c.save()
  c.translate(lens.centre, 0)
  c.scale(direction, 1)
  c.imageSmoothingEnabled = false
  function point(x: number, z: number, y: number) {
    const { scale, y: top } = lens.point(0, z, y)
    return { x: (x - eye) * scale, y: top, scale }
  }

  // Each vertical fall has a one-block front face and a foreshortened
  // inside face. Sample that face in vertical strips at the projected depth.
  function cascade(sign: number, z: number, depth: number, top: number, bottom: number) {
    const edge = point(sign * half, z, top)
    const end = point(sign * half, z + depth, top)
    const h = top - bottom
    const v = 16 - ((top * texels) % 16)
    const w = Math.abs(edge.x - end.x)
    c.fillStyle = '#5813104d'
    for (let dx = 0; dx < w; dx += step) {
      const t = dx / w
      const x = edge.x - sign * dx - (sign > 0 ? step : 0)
      const scale = edge.scale + (end.scale - edge.scale) * t
      const y = edge.y + (end.y - edge.y) * t
      const u = (t * end.scale * depth * texels) / scale
      c.drawImage(fall, u, v, 1, h * texels, x, y, step, h * scale + 1)
      c.fillRect(x, y, step, h * scale + 1)
    }
    const x = edge.x - (sign < 0 ? edge.scale : 0)
    c.drawImage(fall, 0, v, texels, h * texels, x, edge.y, edge.scale, h * edge.scale + 1)
    c.fillStyle = '#7d1b031f'
    c.fillRect(x, edge.y, edge.scale, h * edge.scale + 1)
  }

  // The channel is a wedge, almost a block deep at the source and a
  // shallow sheet where it pours over the other side.
  const slope = 0.39 / lip
  const depth = (x: number) => 0.5 - x * slope
  const a = point(-lip, near, 0)
  const span = 2 * lip
  cascade(1, near, 2, depth(half), river)
  // Cut the front face from one tile strip so the sides stay pixel sharp
  // without drawing each column of texels separately.
  const w = (lip + half) * a.scale
  c.save()
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(a.x, a.y - depth(-lip) * a.scale)
  c.lineTo(a.x + w, a.y - depth(half) * a.scale)
  c.lineTo(a.x + w, a.y)
  c.clip()
  c.drawImage(fall, 0, 0, (lip + half) * texels, texels, a.x, a.y - a.scale, w, a.scale)
  c.fillStyle = '#821b044d'
  c.fillRect(a.x, a.y - a.scale, w, a.scale)
  c.restore()

  // Shear the scanlines so the surface meets the sloped face exactly.
  // Each strip covers one source texel in depth, projected at both ends.
  c.save()
  c.transform(1, slope, 0, 1, 0, 0)
  const altitude = lens.altitude - depth(eye)
  for (let i = 0; i < 2 * texels; i++) {
    const s = lens.point(0, far - i / texels).scale
    const next = lens.point(0, far - (i + 1) / texels).scale
    c.drawImage(
      across,
      0,
      i,
      span * texels,
      1,
      -(lip + eye) * s,
      lens.horizon + altitude * s,
      span * s,
      altitude * (next - s) + step,
    )
  }
  c.restore()

  const inlet = point(-half - 0.5, near + 0.5, depth(-half))
  const outlet = point(half + 0.5, near, depth(half))
  const source = point(-half - 0.5, near + 0.5, ceiling)
  // The underside of the overhang catches light along the opening.
  const glow = c.createLinearGradient(inlet.x - 1.8 * inlet.scale, 0, inlet.x + 1.8 * inlet.scale, 0)
  glow.addColorStop(0, '#ff730000')
  glow.addColorStop(0.5, '#ff6e003d')
  glow.addColorStop(1, '#ff730000')
  c.fillStyle = glow
  c.fillRect(inlet.x - 1.8 * inlet.scale, source.y, 3.6 * inlet.scale, inlet.y - source.y)
  cascade(-1, near + 0.5, 1, ceiling + 0.15, depth(-half))
  flame(source.x, source.y, inlet.scale * 2.5, 0.34)
  flame(inlet.x, inlet.y, inlet.scale * 2.2, 0.26)
  flame(outlet.x, outlet.y, outlet.scale * 1.6, 0.18)

  // Sparse lava pops use the same match time on both screens.
  if (!scene.reduced) {
    for (let i = 0; i < 3; i++) {
      const cycle = time * 0.72 + i / 3
      const t = (cycle % 1) * 2.4
      if (t > 1) continue
      const x = 1.95 * Math.sin(row + i * 3.8 + Math.floor(cycle) * 9)
      const p = point(x + 0.24 * t, near + 0.65 + 0.3 * i, depth(x) + 3.6 * t * (1 - t))
      const size = p.scale * 0.26 * (1 - t * t)
      c.drawImage(texture('lava'), p.x - size / 2, p.y - size / 2, size, size)
    }
  }
  c.restore()
}
