import type { Game } from '../types'
import type { Frame } from './index'
import { drawBoard } from './draw'
import { arenaDisplay } from './view'
import { HEIGHT, WIDTH } from './pinball'
import { allowance } from './board'

export const showdownTitle = 'Bumper Balls 64'
export function showdownReady(isGenie: boolean, humanity: number) {
  return {
    landscape: !isGenie,
    instructions: isGenie
      ? 'Tap the gold strip to drop a ball. You have ' + allowance(humanity) + ' balls.'
      : 'Drag to steer. Knock the others off the platform.',
  }
}

export const showdownController: Game['controller'] = (phone) => {
  const { root } = phone
  const doc = root.ownerDocument
  const panel = doc.createElement('div')
  panel.className = 'showdown-pad'
  panel.hidden = true
  root.append(panel)
  const status = doc.createElement('strong'),
    field = doc.createElement('div'),
    drop = doc.createElement('button'),
    canvas = doc.createElement('canvas'),
    hint = doc.createElement('p')
  field.className = 'showdown-field'
  drop.className = 'showdown-drop'
  drop.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End Enter Space')
  field.append(drop, canvas)
  const toggle = doc.createElement('button')
  toggle.className = 'action'
  const toggleLabel = doc.createElement('span')
  toggle.append(toggleLabel)
  const pen = canvas.getContext('2d')!
  const display = arenaDisplay(pen, phone.playerId)
  const joystick = doc.createElement('div')
  joystick.className = 'showdown-stick'
  joystick.setAttribute('aria-hidden', 'true')
  const knob = doc.createElement('span')
  joystick.append(knob)
  panel.append(status, field, toggle, hint, joystick)
  let last: Frame | undefined,
    targeting = false,
    aim = 0.5,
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
    else display.draw(arena, last.time, last.genieSeat)
    panel.classList.toggle('steering', !board)
    joystick.hidden = !!board
    drop.hidden = !boardOpen
    drop.disabled = !boardOpen || !board.remaining || board.closed || paused || !!arena.winner
    toggle.hidden = !board
    toggle.disabled = !!arena.winner
    if (board) {
      const label = board.closed ? 'Drops closed' : board.remaining ? 'Drop a ball' : 'No balls left'
      if (drop.textContent !== label) drop.textContent = label
      status.textContent = board.remaining + ' balls' + (targeting ? '  ·  ' + board.tokens + ' tokens' : '')
      toggleLabel.textContent = targeting ? 'Back to Pachinko' : 'Terrorize the Game  ·  ' + board.tokens
      hint.textContent = targeting
        ? board.tokens
          ? 'Tap to throw · 1 token'
          : 'Land on ✦ in Pachinko first.'
        : board.last || 'Land on ✦ to earn a token.'
      canvas.setAttribute('aria-label', targeting ? 'Choose impact point' : 'Pachinko drop board')
    } else {
      const me = arena.players.find((p) => p.id === phone.playerId)
      status.textContent = me ? me.name + ' · You’re ball ' + me.seat : 'You rolled out!'
      hint.textContent = me ? 'Drag to steer.' : 'Watch the arena.'
      canvas.setAttribute('aria-label', 'Drag to steer')
      joystick.hidden = !me || !!arena.winner
      joystick.style.left = stick ? stick.x + 'px' : ''
      joystick.style.top = stick ? stick.y + 'px' : ''
      knob.style.transform = stick ? 'translate(' + stick.dx * 35 + 'px,' + stick.dy * 35 + 'px)' : ''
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
  function setAim(x: number) {
    aim = Math.max(0, Math.min(1, x))
    drop.style.setProperty('--aim', aim * 100 + '%')
    drop.setAttribute('aria-description', 'Aim ' + Math.round(aim * 100) + '%. Use left and right arrows.')
  }
  setAim(aim)
  drop.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') setAim(aim - 0.05)
    else if (e.key === 'ArrowRight') setAim(aim + 0.05)
    else if (e.key === 'Home') setAim(0)
    else if (e.key === 'End') setAim(1)
    else {
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
      return
    }
    e.preventDefault()
  }
  drop.onpointerdown = (e) => {
    if (drop.disabled || e.button !== 0) return
    // Touch browsers can retarget a nearby tap on the board to the button.
    const rect = drop.getBoundingClientRect()
    if (e.clientY < rect.top || e.clientY >= rect.bottom || e.clientX < rect.left || e.clientX >= rect.right)
      return
    setAim((e.clientX - rect.left) / rect.width)
    send('drop', aim)
  }
  drop.onclick = (e) => {
    // Keyboard and assistive activation have no preceding pointer press.
    if (e.detail === 0) send('drop', aim)
  }
  panel.onpointerdown = (e) => {
    if (!last || paused || last.arena.winner || e.button !== 0) return
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top
    if (last.board) {
      if (e.target !== canvas) return
      if (targeting) {
        const point = display.target(x / rect.width, y / rect.height)
        if (point && Math.hypot(point.x, point.y) <= last.arena.radius) send('target', point.x, point.y)
      }
    } else if (!stick && last.arena.players.some((p) => p.id === phone.playerId)) {
      e.preventDefault()
      panel.setPointerCapture(e.pointerId)
      const area = panel.getBoundingClientRect()
      stick = { id: e.pointerId, x: e.clientX - area.left, y: e.clientY - area.top, dx: 0, dy: 0 }
      paint()
    }
  }
  panel.onpointermove = (e) => {
    if (!stick || e.pointerId !== stick.id) return
    const rect = panel.getBoundingClientRect()
    const x = e.clientX - rect.left - stick.x,
      y = e.clientY - rect.top - stick.y
    const length = Math.max(46, Math.hypot(x, y))
    stick.dx = x / length
    stick.dy = y / length
    send('steer', stick.dx, stick.dy)
    paint()
  }
  function release() {
    if (!stick) return
    stick = undefined
    send('steer', 0)
    paint()
  }
  panel.onlostpointercapture =
    panel.onpointercancel =
    panel.onpointerup =
      (e) => {
        if (e.pointerId === stick?.id) release()
      }
  doc.defaultView?.addEventListener('blur', release)
  return {
    receive(data) {
      const f = data as Frame
      if (last && (last.epoch > f.epoch || (last.epoch === f.epoch && last.time > f.time))) return
      if (last?.epoch !== f.epoch || f.arena.winner) stick = undefined
      last = f
      panel.hidden = false
      paint()
    },
    paused(value) {
      paused = value
      if (value) stick = undefined
      paint()
    },
    stop() {
      doc.defaultView?.removeEventListener('blur', release)
      display.stop()
      panel.remove()
    },
  }
}
