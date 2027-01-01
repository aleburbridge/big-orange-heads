import map from './boiler.json'
import { colors } from '../../colors'
import { exit, viewWidth, viewHeight, ceiling } from './world'
import { guns, type Arena } from './match'

type State = Arena['state']

// HUD coordinates follow the original 800 by 80 display. Sheets are rendered at 2x.
export function hud(
  ctx: CanvasRenderingContext2D,
  image: (name: string) => HTMLImageElement,
  reduced: boolean,
) {
  const ui = image('hud'),
    steel = image('steel')
  void document.fonts.load('20px "Arena HUD"').catch(() => {})
  function part(x: number, y: number, w: number, h: number, dx: number, dy: number, dw = w, dh = h) {
    if (ui.naturalWidth) ctx.drawImage(ui, x * 2, y * 2, w * 2, h * 2, dx, dy, dw, dh)
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    fill = '#fff',
    align: CanvasTextAlign = 'center',
    maxWidth = 800,
  ) {
    ctx.save()
    ctx.font = size + 'px "Arena HUD", "Orange Hand", sans-serif'
    ctx.textAlign = align
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#000c'
    ctx.lineWidth = Math.max(2, size * 0.13)
    ctx.fillStyle = fill
    const title = value.toUpperCase()
    ctx.strokeText(title, x, y, maxWidth)
    ctx.fillText(title, x, y, maxWidth)
    ctx.restore()
  }
  function panel(x: number, y: number, w: number, h: number) {
    ctx.fillStyle = '#161616'
    ctx.fillRect(x, y, w, h)
    if (steel.naturalWidth)
      ctx.drawImage(steel, 0, 0, Math.min(1600, w * 2), Math.min(160, h * 2), x, y, w, h)
  }
  function cursor(age: number) {
    const frame = reduced || age < 0 || age >= 8 ? 0 : 1 + Math.floor(age / 2)
    part(680 + (frame % 3) * 40, 28 + Math.floor(frame / 3) * 40, 35, 35, 132, -19, 38, 38)
  }
  function brackets(x: number, y: number, w: number, h: number, color: string) {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = color
    ctx.fillRect(-w / 2, -h / 2, w, h)
    // The source key prompt includes both brackets. Keep their stroke width fixed.
    part(56, 199, 14, 53, -w / 2, -h / 2, 14, h)
    part(93, 199, 14, 53, w / 2 - 14, -h / 2, 14, h)
    ctx.restore()
  }
  function meter(right: boolean, fraction: number, phase: number) {
    const x = right ? 500 : 0
    part(x, 0, 300, 25, x, 5)
    const fill = Math.min(300, Math.max(0, Math.ceil(300 * fraction)))
    if (!fill) return
    ctx.save()
    ctx.translate(x, 5)
    const start = right ? 300 - fill : 0
    ctx.beginPath()
    ctx.rect(start, 0, fill, 25)
    ctx.clip()
    ctx.beginPath()
    const edge = right ? start : fill
    ctx.moveTo(edge, 0)
    ctx.lineTo(edge, 13)
    ctx.lineTo(edge + (right ? 12 : -12), 25)
    ctx.lineTo(right ? 312 : -12, 25)
    ctx.lineTo(right ? 312 : -12, 0)
    ctx.clip()
    part(phase, right ? 60 : 30, 300, 25, 0, 0)
    ctx.restore()
  }
  function minimap(s: State) {
    const obj = s.hasKey ? exit : s.key
    ctx.save()
    ctx.translate(800, 0)
    ctx.fillStyle = '#080808'
    ctx.fillRect(0, 0, 84, 80)
    ctx.translate(2, 12)
    ctx.scale(80 / viewWidth, 80 / viewWidth)
    ctx.beginPath()
    ctx.rect(0, 0, viewWidth, viewHeight)
    ctx.clip()
    ctx.translate(0, -ceiling)
    ctx.fillStyle = '#909090'
    for (const rect of map.rects) ctx.fillRect(rect[0], rect[1], rect[2], rect[3])
    for (const z of s.zombies)
      if (!z.back) {
        ctx.fillStyle = colors[z.index]
        ctx.fillRect(z.x - 1, z.y - 2, 2, 2)
      }
    ctx.strokeStyle = s.hasKey ? '#8bf5ae' : '#ffce53'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(obj.x, obj.y - 1, 3.3, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#8bf5ae'
    ctx.fillRect(s.hero.x - 2, s.hero.y - 3, 4, 4)
    ctx.restore()
  }
  function bar(s: State, width: number, height: number, barHeight: number) {
    const weapon = guns[s.gun]
    const phase = reduced ? 0 : Math.floor(s.tick / 2) % 25
    ctx.save()
    ctx.setTransform(width / 884, 0, 0, barHeight / 80, 0, height - barHeight)
    panel(0, 0, 800, 80)
    minimap(s)
    meter(false, s.hero.hp / s.health, phase)
    meter(true, s.gun ? s.ammo / weapon.ammo : 1, phase)
    part(313, 0, 175, 25, 313, 5)
    part(500, 28 + 25 * Math.floor(phase / 5), 175, 25, 313, 5)
    text('HEALTH: ' + Math.ceil(s.hero.hp) + '/' + s.health, 14, 24, 18, '#fff', 'left')
    text('KEYCARD ' + Number(s.hasKey) + '/1', 400, 24, 18)
    text('AMMO: ' + (s.gun ? s.ammo : 'UNLIMITED'), 786, 24, 18, '#fff', 'right')
    const time = Math.ceil((s.deadline - s.tick) / 60)
    const timer = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0')
    part(432, 201, 41, 51, 7, 33, 33, 42)
    text('TIME: ' + timer, 50, 63, 26, time <= 10 ? '#ff5353' : '#fff', 'left')
    text(
      s.hasKey ? 'REACH THE EXIT' : 'FIND KEYCARD',
      400,
      61,
      18,
      s.hasKey ? '#8bf5ae' : '#ffdc70',
      'center',
      164,
    )
    text(weapon.name, 786, 62, 22, '#fff', 'right', 270)
    ctx.restore()
  }
  return { part, text, panel, cursor, bar, brackets }
}
