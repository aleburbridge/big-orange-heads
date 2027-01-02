import { phoneControls } from '../phoneControls'
import type { Game } from '../types'
import type { Frame } from './index'
import { showdownTitles } from './titles'
import { arenaDisplay } from './view'
import { setText } from '../arcade/shared'
export function showdownReady(isGenie: boolean) {
  return {
    landscape: !isGenie,
    instructions: isGenie
      ? 'Tap the arena to launch a metal ball every 8 seconds.'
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
    canvas = doc.createElement('canvas'),
    hint = doc.createElement('p')
  field.className = 'showdown-field'
  field.append(canvas)
  canvas.width = canvas.height = 900
  const pen = canvas.getContext('2d')!
  const display = arenaDisplay(pen, phone.playerId)
  const joystick = doc.createElement('div')
  joystick.className = 'showdown-stick'
  joystick.hidden = true
  joystick.setAttribute('aria-hidden', 'true')
  const knob = doc.createElement('span')
  joystick.append(knob)
  panel.append(status, field, hint, joystick)
  let last: Frame | undefined,
    seq = 0,
    paused = false
  const controls = phoneControls(root, () => {
    if (controls.held(panel)) release()
  })
  const origin = { x: 0, y: 0 }
  function reset() {
    controls.reset()
    joystick.style.left = joystick.style.top = knob.style.transform = ''
  }
  function release() {
    reset()
    send('steer', 0)
  }
  // Controls close at the rim, before the winner is announced at the splash.
  const active = (frame: Frame) => frame.arena.players.length > 1
  function paint(frame: Frame) {
    const { arena, cooldown } = frame
    display.draw(arena, frame.time, frame.genieSeat)
    if (cooldown !== undefined) {
      if (!active(frame)) {
        setText(status, showdownTitles.bumperBalls)
        setText(hint, 'Watch the arena.')
        return
      }
      setText(status, cooldown ? 'Metal ball · ' + Math.ceil(cooldown) + 's' : 'Metal ball ready')
    } else {
      const me = arena.players.find((p) => p.id === phone.playerId)
      setText(status, me ? me.name + ' · You’re ball ' + me.seat : 'You rolled out!')
      joystick.hidden = !me || !active(frame)
      if (joystick.hidden && controls.held(panel)) reset()
      setText(hint, joystick.hidden ? 'Watch the arena.' : 'Drag to steer.')
    }
  }
  function send(kind: string, x: number, y = 0) {
    if (last && !paused && active(last))
      phone.send(
        { kind, x, y, seq: ++seq, epoch: last.epoch },
        kind === 'steer' && (x || y) ? 'fast' : 'reliable',
      )
  }
  canvas.onpointerdown = (e) => {
    if (!last || paused || !active(last) || e.button !== 0 || last.cooldown !== 0) return
    const rect = canvas.getBoundingClientRect()
    const point = display.target((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
    if (point && Math.hypot(point.x, point.y) <= last.arena.radius) send('target', point.x, point.y)
  }
  controls.bind(panel, {
    enabled: () => !paused && !joystick.hidden,
    down(e) {
      const area = panel.getBoundingClientRect()
      origin.x = e.clientX - area.left
      origin.y = e.clientY - area.top
      joystick.style.left = origin.x + 'px'
      joystick.style.top = origin.y + 'px'
    },
    move(e) {
      const rect = panel.getBoundingClientRect()
      const x = e.clientX - rect.left - origin.x,
        y = e.clientY - rect.top - origin.y
      const length = Math.max(46, Math.hypot(x, y))
      const dx = x / length,
        dy = y / length
      send('steer', dx, dy)
      knob.style.transform = 'translate(' + dx * 35 + 'px,' + dy * 35 + 'px)'
    },
    release,
  })
  return {
    receive(data) {
      const f = data as Frame
      if (last && (last.epoch > f.epoch || (last.epoch === f.epoch && last.time > f.time))) return
      if (last?.epoch !== f.epoch) reset()
      if (!last) {
        const genie = f.cooldown !== undefined
        panel.hidden = false
        panel.classList.toggle('steering', !genie)
        canvas.setAttribute('aria-label', genie ? 'Choose impact point' : 'Drag to steer')
        if (genie) hint.textContent = 'Tap the arena to throw'
      }
      last = f
      paint(f)
    },
    paused(value) {
      paused = value
      if (value) reset()
    },
    stop() {
      controls.stop()
      display.stop()
      panel.remove()
    },
  }
}
