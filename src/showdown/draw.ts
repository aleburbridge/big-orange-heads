import { GOAL, WIDTH, HEIGHT } from './pinball'
import { field, pockets, type BoardView } from './board'
import { flightSeconds, type ArenaView } from './arena'
import { colors } from '../colors'
import { statIconUrl } from '../StatIcon'

type Pen = CanvasRenderingContext2D
const gold = '#f1b93d',
  ink = '#151318',
  white = '#fff3d9'
const scraps = new Map<string, HTMLImageElement>()
function cut(c: Pen, id: string, x: number, y: number, w: number, h = w) {
  drawImage(c, import.meta.env.BASE_URL + 'art/' + id + '.webp', x, y, w, h)
}
function drawImage(c: Pen, src: string, x: number, y: number, w: number, h = w) {
  if (typeof Image === 'undefined') return
  let image = scraps.get(src)
  if (!image) {
    image = new Image()
    image.src = src
    scraps.set(src, image)
  }
  if (!image.complete || !image.naturalWidth) return false
  c.drawImage(image, x, y, w, h)
  return true
}
function circle(c: Pen, x: number, y: number, r: number, fill: string, stroke?: string, width = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
}
function label(c: Pen, text: string, x: number, y: number, size: number, color = white, max = 880) {
  c.fillStyle = color
  c.font = '900 ' + size + 'px "DM Sans Variable",sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x, y, max)
}
function marble(c: Pen, x: number, y: number, r: number, art: string) {
  circle(c, x + 3, y + 6, r, '#0006')
  circle(c, x, y, r, ink, white, 2)
  cut(c, art, x - r, y - r, 2 * r)
}
export const center = 500,
  scale = 416
export const nameLabelSeconds = 10
export function drawArena(c: Pen, a: ArenaView, time: number, self?: string) {
  c.setTransform(c.canvas.width / 1000, 0, 0, c.canvas.height / 1000, 0, 0)
  c.clearRect(0, 0, 1000, 1000)
  c.save()
  c.translate(center, center)
  const r = a.radius * scale
  circle(c, 0, 15, r + 5, ink, gold, 4)
  circle(c, 0, 0, r + 5, ink, gold, 7)
  cut(c, 'chart', -r, -r, r * 2)
  label(c, '▲', 0, -461, 35, gold)
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const b of a.metal) {
    const x = b.x * scale,
      y = b.y * scale,
      t = Math.min(1, b.age / flightSeconds)
    const wave = (b.age - flightSeconds) / 0.36
    if (t < 1) {
      circle(c, x, y, b.r * scale, '#fa524b77', '#ff695f', 5)
      if (reduced) continue
    }
    if (wave >= 0 && wave < 1) circle(c, x, y, 280 * wave, 'transparent', '#ffd582', 10 * (1 - wave))
    marble(c, x * t, 610 * (1 - t) + y * t - 880 * t * (1 - t), b.r * scale * (1.5 - 0.5 * t), 'moon')
  }
  for (const p of a.players) {
    const x = p.x * scale,
      y = p.y * scale
    if (p.id === self) circle(c, x, y, 49, 'transparent', white, 6)
    marble(
      c,
      x,
      y,
      p.r * scale,
      ['slice', 'planet', 'mars', 'coin', 'iris', 'moon', 'eclipse', 'orange'][p.seat - 1],
    )
    circle(c, x, y, 22, colors[p.seat - 1], ink, 2)
    label(c, String(p.seat), x, y + 2, 40, ink)
    if (time >= nameLabelSeconds) continue
    const tx = Math.min(407, Math.max(-407, x))

    c.save()
    c.translate(tx, y + 62)
    c.rotate(p.seat % 2 ? -0.033 : 0.025)
    c.beginPath()
    c.moveTo(-90, -18)
    c.lineTo(-14, -19)
    c.lineTo(-11, -16)
    c.lineTo(87, -18)
    c.lineTo(90, 17)
    c.lineTo(10, 19)
    c.lineTo(-87, 17)
    c.closePath()
    c.fillStyle = ink
    c.fill()
    label(c, p.id === self ? 'YOU' : p.name, 0, 1, 29, white, 165)
    c.restore()
  }
  c.restore()
}
const short = {
  gold: 'G',
  love: 'LUV',
  respect: 'RES',
  iq: 'IQ',
  luck: 'LCK',
  strength: 'STR',
  piousness: 'PIO',
}
export function drawBoard(c: Pen, b: BoardView) {
  c.setTransform(c.canvas.width / WIDTH, 0, 0, c.canvas.height / HEIGHT, 0, 0)
  c.fillStyle = '#132737'
  c.fillRect(0, 0, WIDTH, HEIGHT)
  cut(c, 'meteor', 0, 0, WIDTH, HEIGHT)
  for (const { x, y } of field.pins) {
    circle(c, x, y + 3, field.pegRadius, '#0009')
    circle(c, x, y, field.pegRadius, '#efbd75', '#fff0c6', 1)
  }
  pockets.forEach((p, i) => {
    const x = field.pitch * i,
      mid = x + field.pitch / 2
    c.fillStyle = p === 'token' ? '#e65e42' : i % 2 ? '#eac88d' : '#f8e5bd'
    c.fillRect(x + 1, GOAL, field.pitch - 2, HEIGHT - GOAL)
    cut(c, p === 'token' ? 'ruby' : 'cream', x + 1, GOAL, field.pitch - 2, HEIGHT - GOAL)
    if (p === 'token') label(c, '✦', mid, GOAL + 28, 36)
    else {
      label(c, '+' + p.amount, mid, GOAL + 14, 19, ink)
      if (!drawImage(c, statIconUrl(p.stat), mid - 13, GOAL + 22, 26))
        label(c, short[p.stat], mid, GOAL + 36, 19, ink)
    }
  })
  for (const ball of b.balls) marble(c, ball.x, ball.y, field.radius, 'coin')
}
