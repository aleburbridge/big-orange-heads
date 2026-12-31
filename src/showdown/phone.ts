import type { Game } from '../types'
import type { Frame } from './index'
import { drawArena, drawBoard, center, scale } from './draw'
import { HEIGHT, WIDTH } from './pinball'
import { allowance } from './board'

export const showdownTitle = 'Crownfall'
export function instructions(isGenie: boolean, humanity: number) {
  return isGenie
    ? 'Tap to drop your ' + allowance(humanity) + ' Pachinko balls. Use tokens to strike the arena.'
    : 'Drag to steer. Knock the others off the shrinking platform to become Genie.'
}

export const showdownController: Game['controller'] = (phone) => {
  const { root } = phone
  const doc = root.ownerDocument
  const panel = doc.createElement('div')
  panel.className = 'crown-pad'
  panel.hidden = true
  root.append(panel)
  const status = doc.createElement('strong'),
    canvas = doc.createElement('canvas'),
    hint = doc.createElement('p')
  const toggle = doc.createElement('button')
  toggle.className = 'action'
  const pen = canvas.getContext('2d')!
  panel.append(status, canvas, toggle, hint)
  let last: Frame | undefined,
    targeting = false,
    seq = 0,
    paused = false
  let stick: { id: number; x: number; y: number; dx: number; dy: number } | undefined
  function paint() {
    if (!last) return
    const { board, arena } = last
    const boardOpen = !!board && !targeting
    const width = boardOpen ? WIDTH * 2 : 900
    if (canvas.width !== width) {
      canvas.width = width
      canvas.height = boardOpen ? HEIGHT * 2 : width
    }
    if (board && !targeting) drawBoard(pen, board)
    else drawArena(pen, arena, phone.playerId)
    toggle.hidden = !board
    toggle.disabled = !!arena.winner
    if (board) {
      status.textContent = board.remaining + ' balls  ·  ' + board.tokens + ' tokens'
      toggle.textContent = targeting ? 'Back to Pachinko' : 'Terrorize the Game  ·  ' + board.tokens
      hint.textContent = targeting
        ? board.tokens
          ? 'Tap the platform to drop a metal ball.'
          : 'Earn a ✦ token in Pachinko first.'
        : '✦ Terrorize token  ·  ' + (board.last || 'Tap the gold strip to drop.')
      canvas.setAttribute('aria-label', targeting ? 'Choose impact point' : 'Pachinko drop board')
    } else {
      const me = arena.players.find((p) => p.id === phone.playerId)
      status.textContent = me ? 'You’re ball ' + me.seat : 'You rolled out!'
      hint.textContent = me
        ? 'Drag anywhere on the arena to steer. Lift to coast.'
        : 'Watch the last players battle for the crown.'
      canvas.setAttribute('aria-label', 'Drag to steer')
      if (stick && me) {
        const n = 1000 / canvas.getBoundingClientRect().width
        pen.fillStyle = '#08183088'
        pen.strokeStyle = '#fff'
        pen.lineWidth = 4
        pen.beginPath()
        pen.arc(stick.x * n, stick.y * n, 46 * n, 0, Math.PI * 2)
        pen.fill()
        pen.stroke()
        pen.fillStyle = '#ffce74'
        pen.beginPath()
        pen.arc((stick.x + stick.dx * 46) * n, (stick.y + stick.dy * 46) * n, 18 * n, 0, Math.PI * 2)
        pen.fill()
      }
    }
    if (arena.winner) hint.textContent = 'Final drops are landing…'
  }
  toggle.onclick = () => {
    targeting = !targeting
    paint()
  }
  function send(kind: string, x: number, y = 0) {
    if (last && !paused && !last.arena.winner)
      phone.send(
        { kind, x, y, seq: ++seq, epoch: last.epoch },
        kind === 'steer' && (x || y) ? 'fast' : 'reliable',
      )
  }
  canvas.onpointerdown = (e) => {
    if (!last || paused || last.arena.winner || e.button !== 0) return
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top
    if (last.board) {
      if (targeting)
        send(
          'target',
          ((x / rect.width) * 1000 - center) / scale,
          ((y / rect.height) * 1000 - center) / scale,
        )
      else if (y / rect.height <= 62 / HEIGHT) send('drop', x / rect.width)
    } else if (!stick) {
      canvas.setPointerCapture(e.pointerId)
      stick = { id: e.pointerId, x, y, dx: 0, dy: 0 }
      paint()
    }
  }
  canvas.onpointermove = (e) => {
    if (!stick || e.pointerId !== stick.id) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left - stick.x,
      y = e.clientY - rect.top - stick.y
    const length = Math.max(46, Math.hypot(x, y))
    stick.dx = x / length
    stick.dy = y / length
    send('steer', stick.dx, stick.dy)
    paint()
  }
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        if (e.pointerId === stick?.id) {
          stick = undefined
          send('steer', 0)
          paint()
        }
      }
  return {
    receive(data) {
      const f = data as Frame
      if (last && (last.epoch > f.epoch || (last.epoch === f.epoch && last.time > f.time))) return
      last = f
      panel.hidden = false
      paint()
    },
    paused(value) {
      paused = value
      if (value) stick = undefined
    },
    stop() {
      panel.remove()
    },
  }
}
