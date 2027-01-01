import { hz, knockback, type Frame } from './match'
import { coast, genieScale, halfDepth, halfWidth, snowballRadius } from './ice'
import { asset } from './audio'
import type { scene } from './scene'

type Pen = CanvasRenderingContext2D
export type Camera = ReturnType<typeof camera>
const inks = ['#00488f', '#ae005b', '#8a4000', '#046231']
function camera(w: number, h: number, f: Frame, yaw: number) {
  const self = f.self === undefined ? undefined : f.players[f.self]
  // Let the last fall play out before the phone cuts to the winning kororā.
  const champion =
    self && f.winner === 'genie' && f.ending >= 38 ? f.players.find((p) => p.genie && !p.out) : undefined
  const me = self && !self.out && !champion ? self : undefined
  const tilt = 0.71,
    cy = h * (me ? 0.43 : 0.55)
  const scale = me
    ? Math.max(w * 0.56, h * 0.62)
    : Math.min(w / (2 * halfWidth + 5), (h * 0.82) / (2 * halfDepth * Math.sin(tilt) + 5))
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  function distance(x: number, y: number) {
    return me ? (x - me.x) * s - (y - me.y) * c : 1
  }
  function project(x: number, y: number, z = 0) {
    if (!me) return [w / 2 + x * scale, cy + (y * Math.sin(tilt) - z * Math.cos(tilt)) * scale, scale]
    const dx = x - me.x,
      dy = y - me.y
    const depth = distance(x, y)
    const k = scale / Math.max(0.15, depth)
    return [w / 2 + (dx * c + dy * s) * k, cy + (1.1 - z) * k, depth > 0 ? k : 0]
  }
  return { me, yaw, scale, tilt, cy, project, distance, champion }
}
function disk(c: Pen, x: number, y: number, r: number, color: string) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
function label(c: Pen, text: string, x: number, y: number, size: number, color = '#fff', border = '#072f56') {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 ' + size + 'px "DM Sans Variable", sans-serif'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.26
  c.strokeStyle = border
  c.strokeText(text, x, y)
  c.fillStyle = color
  c.fillText(text, x, y)
}

// Keep the first-person sight line and the actual rim even with WebGL unavailable.
function fallback(c: Pen, cam: Camera) {
  const { width: w, height: h } = c.canvas
  c.fillStyle = '#9adefa'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#20639b'
  c.fillRect(0, cam.me ? cam.cy : 0, w, h)
  c.beginPath()
  // Clip the coastline at the near plane before applying perspective.
  let a = coast[coast.length - 1]
  const near = 0.2
  for (const b of coast) {
    const start = cam.distance(a.x, a.y),
      end = cam.distance(b.x, b.y)
    const crosses = start >= near !== end >= near
    if (crosses) {
      const t = (near - start) / (end - start)
      const [x, y] = cam.project(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
      c.lineTo(x, y)
    }
    if (end >= near) {
      const [x, y] = cam.project(b.x, b.y)
      c.lineTo(x, y)
    }
    a = b
  }
  c.closePath()
  c.lineWidth = 4
  c.strokeStyle = '#62bdd7'
  c.stroke()
  c.fillStyle = '#c5f1ff'
  c.fill()
}

export function display(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { alpha: false })!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const abort = new AbortController()
  const icons = [
    'korora.webp',
    'pingouinRouge.png',
    'pingouinJaune.png',
    'pingouinVert.png',
    'pingouinMort.png',
    'crossHair.png',
  ].map((name) => {
    const image = new Image()
    image.src = asset(name)
    return image
  })
  let render: Awaited<ReturnType<typeof scene>> | undefined
  if (typeof WebGL2RenderingContext !== 'undefined')
    void import('./scene')
      .then((m) => m.scene(abort.signal))
      .then((draw) => {
        if (!abort.signal.aborted) render = draw
      })
      .catch(() => abort.abort())
  let firstFrame: Frame | undefined
  function draw(f: Frame, yaw = 0) {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const ratio = Math.min(
      devicePixelRatio,
      f.self === undefined
        ? 1440 / canvas.clientWidth
        : 800 / Math.max(canvas.clientWidth, canvas.clientHeight),
    )
    const w = Math.round(canvas.clientWidth * ratio),
      h = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    } else if (f === firstFrame) return
    // The countdown holds a single snapshot. Draw it once after the 3D scene loads.
    firstFrame = f.tick === 0 && render ? f : undefined
    const cam = camera(w, h, f, yaw)
    const { me, project } = cam
    if (render)
      try {
        render(c, f, cam, reduced.matches)
      } catch {
        render = undefined
        abort.abort()
      }
    if (!render) fallback(c, cam)
    canvas.dataset.view = (me ? 'first-person' : 'overhead') + (render ? '-3d' : '-flat')
    const size = Math.min(w / 21, h / 13, 22 * ratio)
    if (cam.champion && render) {
      canvas.dataset.view = 'victory-3d'
      if (canvas.getAttribute('aria-label') !== 'Genie wins') canvas.setAttribute('aria-label', 'Genie wins')
      label(c, 'Genie wins', w / 2, size * 1.5, size * 1.7, '#ffe467')
      label(c, f.summary, w / 2, size * 3.1, size * 0.86)
      return
    }
    const alive = f.players.filter((p) => !p.out && !p.genie).length
    const seconds = Math.ceil((f.limit - f.tick) / hz)
    const push = knockback(f.tick / hz).toFixed(1) + '×'
    const time = f.tick + f.ending
    const tags: { x: number; y: number; margin: number }[] = []
    for (const p of f.players) {
      const [x, y, k] = project(p.x, p.y)
      if (!k || p === me) continue
      if (p.out) {
        const age = (time - p.out) / hz
        if (age < 1 && !reduced.matches) {
          c.globalAlpha = 1 - age
          for (let i = 0; i < 14; i++)
            disk(
              c,
              x + Math.cos(i * 5) * k * age * 2,
              y + (age * age * 5 - age * (3 + (i % 4))) * k,
              k * 0.1,
              'white',
            )
          c.globalAlpha = 1
        }
        continue
      }
      if (!render) {
        const icon = icons[p.skin]
        const span = p.genie ? 2.85 * genieScale * k : 2 * k
        if (icon.naturalWidth) c.drawImage(icon, x - span / 2, y - 0.94 * span, span, span)
        else disk(c, x, y - span / 2, span * 0.35, inks[p.skin])
      }
      if (!reduced.matches && time - p.hit < 15) {
        const age = (time - p.hit) / 15
        for (let i = 0; i < 10; i++)
          disk(
            c,
            x + k * age * Math.sin(i * 3.8) * 1.45,
            y - k * (0.8 + Math.cos(i * 3.8) * age),
            k * 0.095,
            'white',
          )
      }
      const top = project(p.x, p.y, p.genie ? (render ? 2.45 : 2.85) * genieScale : 2)[1]
      const tag = me ? (p.genie ? '◆ Genie' : me.genie ? p.name : 'Ally') : (p.genie ? '◆ ' : '') + p.name
      const font = me ? size * 0.86 : Math.min(size, 1.12 * k)
      const short = tag.length > 12 ? tag.slice(0, 11) + '…' : tag
      const margin = font * (short.length * 0.3 + 0.55)
      if (x < 0 || x > w) continue
      const tx = Math.min(w - margin, Math.max(margin, x))
      // Only the host has a score line. Let a close target's label leave the
      // phone viewport instead of pinning it over the penguin's face.
      let ty = top - font * 0.62
      if (f.self === undefined) ty = Math.max(size * 2.8, ty)
      while (tags.some((t) => Math.abs(t.x - tx) < margin + t.margin && Math.abs(t.y - ty) < font * 1.2))
        ty -= font * 1.28
      if (ty < font) continue
      tags.push({ x: tx, y: ty, margin })
      label(c, short, tx, ty, font, p.genie ? '#ffe467' : 'white', inks[p.skin])
    }
    for (const b of f.balls) {
      const [x, y, k] = project(b.x, b.y, 1.1)
      if (!k || (me && Math.hypot(b.x - me.x, b.y - me.y) <= 0.6)) continue
      const r = Math.max(me ? 3 : 4, k * snowballRadius)
      if (b.tail && !reduced.matches) {
        const [tx, ty] = project(b.tail.x, b.tail.y, 1.1)
        c.beginPath()
        c.moveTo(tx, ty)
        c.lineTo(x, y)
        c.lineWidth = r * 1.2
        c.strokeStyle = '#fff9'
        c.stroke()
      }
      c.lineWidth = Math.max(1, r * 0.22)
      c.strokeStyle = b.genie ? '#00488f' : '#bc2559'
      disk(c, x, y, r, render && k * snowballRadius >= r ? 'transparent' : 'white')
      c.stroke()
    }
    if (me) {
      if (!reduced.matches && time - me.hit < 14) {
        c.lineWidth = size * (1 - (time - me.hit) / 14)
        c.strokeStyle = '#f85445'
        c.strokeRect(0, 0, w, h)
      }
      const sight = icons[5]
      if (!f.winner && sight.naturalWidth) {
        const r = size * 0.7
        c.save()
        c.filter = 'brightness(0.38) drop-shadow(0 0 1px white)'
        if (f.tick - me.shot < f.reload) c.globalAlpha = 0.45
        c.drawImage(sight, w / 2 - r, cam.cy - r, 2 * r, 2 * r)
        c.restore()
      }
    } else if (f.self === undefined) {
      label(
        c,
        seconds + 's     ' + push + ' push     ' + alive + ' human' + (alive === 1 ? '' : 's'),
        w / 2,
        size * 1.38,
        size * 1.15,
      )
    }
    const outcome = f.winner === 'genie' ? 'Genie wins' : 'Humans win'
    const out = f.self !== undefined && f.players[f.self].out
    if (f.winner) {
      label(c, outcome, w / 2, h * 0.46, size * 1.8, '#ffe467')
      label(c, f.summary, w / 2, h * 0.46 + size * 2, size * 0.86)
    } else if (out && icons[4].naturalWidth)
      c.drawImage(icons[4], w / 2 - size, h - size * 2.4, size * 2, size * 2.16)
    const description = f.winner
      ? outcome
      : out
        ? 'You fell in'
        : me
          ? 'First person'
          : 'Overhead · ' + alive + ' humans · ' + seconds + 's · ' + push + ' push'
    if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description)
  }
  return {
    draw,
    stop() {
      abort.abort()
      for (const icon of icons) icon.removeAttribute('src')
    },
  }
}
