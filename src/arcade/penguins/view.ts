import { blastRadius, blastTicks, hz, knockback, type Frame } from './match'
import { pickups, genieScale, halfDepth, halfWidth, projectileRadius } from './ice'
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
  return { me, yaw, scale, tilt, cy, project, champion }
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
  c.font = '900 ' + size + 'px "Orange Hand", sans-serif'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.26
  c.strokeStyle = border
  c.strokeText(text, x, y)
  c.fillStyle = color
  c.fillText(text, x, y)
}

export function display(canvas: HTMLCanvasElement, reuseFor?: HTMLElement) {
  const c = canvas.getContext('2d')!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const icons = [
    'pingouinMort.png',
    'crossHair.png',
    'fleche.png',
    'bonusdemo1.png',
    'bonusdemo2.png',
    'bonusdemo3.png',
    'poisson1.png',
    'poisson2.png',
  ].map((name) => {
    const image = new Image()
    image.src = asset(name)
    return image
  })
  const [fallen, sight, arrow, dynamite, bomb, burst, fishA, fishB] = icons
  const badges = { dynamite, bomb, burst }
  let render: Awaited<ReturnType<typeof scene>> | undefined
  let lastDraw: { frame: Frame; ending: number; yaw: number; reduced: boolean } | undefined
  let abort = new AbortController()
  let retry: number | undefined

  function recover(error: unknown) {
    if (abort.signal.aborted) return
    console.warn('Retrying Penguin’s Arena 3D scene', error)
    abort.abort()
    render = undefined
    lastDraw = undefined
    retry = window.setTimeout(() => {
      abort = new AbortController()
      load()
    }, 1000)
  }
  async function load() {
    try {
      const m = await import('./scene')
      if (abort.signal.aborted) return
      const draw = await m.scene(abort.signal, canvas, reuseFor)
      if (!abort.signal.aborted) render = draw
    } catch (error) {
      recover(error)
    }
  }
  void load()
  function draw(f: Frame, yaw = 0) {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    const ratio = Math.min(
      devicePixelRatio,
      f.self === undefined ? 1440 / clientWidth : 800 / Math.max(clientWidth, clientHeight),
    )
    const w = Math.round(clientWidth * ratio),
      h = Math.round(clientHeight * ratio)
    const resized = canvas.width !== w || canvas.height !== h
    if (resized) {
      canvas.width = w
      canvas.height = h
    } else if (
      lastDraw?.frame === f &&
      lastDraw.ending === f.ending &&
      lastDraw.yaw === yaw &&
      lastDraw.reduced === reduced.matches
    )
      return
    const size = Math.min(w / 21, h / 13, 22 * ratio)
    if (!render) {
      const mode = render === null ? 'unavailable' : 'loading'
      if (!resized && canvas.dataset.view === mode) return
      const text = render === null ? '3D arena unavailable' : 'Loading ice…'
      canvas.dataset.view = mode
      canvas.setAttribute('aria-label', text)
      c.fillStyle = '#20639b'
      c.fillRect(0, 0, w, h)
      label(c, text, w / 2, h / 2, size)
      return
    }
    const cam = camera(w, h, f, yaw)
    const { me, project } = cam
    try {
      render(f, cam, reduced.matches)
      c.clearRect(0, 0, w, h)
    } catch (error) {
      recover(error)
      return
    }
    // Phones can repaint several times between packets. Only redraw a held
    // snapshot when local steering, the victory animation or the viewport changes.
    lastDraw = { frame: f, ending: f.ending, yaw, reduced: reduced.matches }
    const mode = cam.champion ? 'victory-3d' : me ? 'first-person-3d' : 'overhead-3d'
    if (canvas.dataset.view !== mode) canvas.dataset.view = mode
    if (cam.champion) {
      if (canvas.getAttribute('aria-label') !== 'Genie wins') canvas.setAttribute('aria-label', 'Genie wins')
      label(c, 'Genie wins', w / 2, size * 1.5, size * 1.7, '#ffe467')
      label(c, f.summary, w / 2, size * 3.1, size * 0.86)
      return
    }
    const alive = f.players.filter((p) => !p.out && !p.genie).length
    const seconds = Math.ceil((f.limit - f.tick) / hz)
    const push = knockback(f.tick / hz).toFixed(1) + '×'
    const time = f.tick + f.ending
    if (arrow.naturalWidth)
      for (const spot of pickups) {
        if (!f.pickups.includes(spot.weapon)) continue
        const [x, y, k] = project(spot.x, spot.y, 2.2)
        if (!k || (me && k > cam.scale / 1.25)) continue
        const span = Math.min(size * 1.7, Math.max(14, k * 1.5))
        c.drawImage(arrow, x - span / 2, y - span, span, span)
      }
    for (const blast of f.blasts) {
      const age = (time - blast.tick) / blastTicks
      if (age >= 1) continue
      c.globalAlpha = 1 - age
      for (let i = 0; i < 16; i++) {
        const image = i % 2 ? fishA : fishB
        if (!image.naturalWidth) continue
        const radius = blastRadius * (reduced.matches ? 0.35 : age)
        const [x, y, k] = project(
          blast.x + Math.sin((i * Math.PI) / 8) * radius,
          blast.y + Math.cos((i * Math.PI) / 8) * radius,
          1.1 + (reduced.matches ? 0 : 4 * age * (1 - age)),
        )
        const span = Math.min(size * 3, k * 0.75)
        if (k) c.drawImage(image, x - span / 2, y - span / 2, span, span)
      }
      c.globalAlpha = 1
    }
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
      const top = project(p.x, p.y, p.genie ? 2.45 * genieScale : 2)[1]
      const tag = me ? (p.genie ? '◆ Genie' : me.genie ? p.name : 'Ally') : (p.genie ? '◆ ' : '') + p.name
      const font = me ? size * 0.86 : Math.min(size, 1.12 * k)
      const short = tag.length > 12 ? tag.slice(0, 11) + '…' : tag
      const margin = font * (short.length * 0.3 + 0.55)
      if (x < 0 || x > w) continue
      const tx = Math.min(w - margin, Math.max(margin, x))
      // Let close targets' labels leave the phone viewport instead of covering their faces.
      let ty = top - font * 0.62
      if (f.self === undefined) ty = Math.max(font, ty)
      while (tags.some((t) => Math.abs(t.x - tx) < margin + t.margin && Math.abs(t.y - ty) < font * 1.2))
        ty -= font * 1.28
      if (ty < font) continue
      tags.push({ x: tx, y: ty, margin })
      label(c, short, tx, ty, font, p.genie ? '#ffe467' : 'white', inks[p.skin])
    }
    for (const b of f.balls) {
      const [x, y, k] = project(b.x, b.y, 1.1)
      if (!k || (me && Math.hypot(b.x - me.x, b.y - me.y) <= 3 * projectileRadius(b))) continue
      const r = Math.max(me ? 3 : 4, k * projectileRadius(b))
      if (b.tail && !reduced.matches) {
        const [tx, ty] = project(b.tail.x, b.tail.y, 1.1)
        c.beginPath()
        c.moveTo(tx, ty)
        c.lineTo(x, y)
        c.lineWidth = r * 1.2
        c.strokeStyle = '#fff9'
        c.stroke()
      }
      if (b.weapon) continue
      c.lineWidth = Math.min(3, Math.max(1, r * 0.22))
      c.strokeStyle = b.genie ? '#00488f' : '#bc2559'
      disk(c, x, y, r, k * projectileRadius(b) >= r ? 'transparent' : 'white')
      c.stroke()
    }
    if (me) {
      if (!reduced.matches && time - me.hit < 14) {
        c.lineWidth = size * (1 - (time - me.hit) / 14)
        c.strokeStyle = '#f85445'
        c.strokeRect(0, 0, w, h)
      }
      if (!f.winner && f.weapon) {
        const icon = badges[f.weapon]
        const y = h * 0.78
        if (icon.naturalWidth) c.drawImage(icon, w / 2 - size, y - size * 2.45, size * 2, size * 2)
      }
      if (!f.winner && sight.naturalWidth) {
        const r = size * 0.7
        c.save()
        c.filter = 'brightness(0.38) drop-shadow(0 0 1px white)'
        if (f.tick - me.shot < f.reload) c.globalAlpha = 0.45
        c.drawImage(sight, w / 2 - r, cam.cy - r, 2 * r, 2 * r)
        c.restore()
      }
    }
    const outcome = f.winner === 'genie' ? 'Genie wins' : 'Humans win'
    const out = f.self !== undefined && f.players[f.self].out
    if (f.winner) {
      label(c, outcome, w / 2, h * 0.46, size * 1.8, '#ffe467')
      label(c, f.summary, w / 2, h * 0.46 + size * 2, size * 0.86)
    } else if (out && fallen.naturalWidth)
      c.drawImage(fallen, w / 2 - size, h - size * 2.4, size * 2, size * 2.16)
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
      window.clearTimeout(retry)
      abort.abort()
      for (const icon of icons) icon.removeAttribute('src')
    },
  }
}
