import type { Phone } from '../../types'
import { element, setText } from '../shared'
import { hz, type Frame } from './match'
import { weaponNames } from './ice'
import { display } from './view'

export const penguinController = (genie: boolean) => (genie ? spectator : controller)

function spectator(phone: Phone) {
  const panel = element(phone.root, 'div', 'penguin-spectator')
  panel.hidden = true
  const canvas = element(panel, 'canvas', 'penguin-eyes')
  const view = display(canvas)
  element(panel, 'strong', '', 'Spectating')
  const win = phone.root.ownerDocument.defaultView!
  let frame: Frame | undefined,
    raf = 0
  function loop() {
    if (frame) {
      if (frame.winner) frame.ending = Math.max(frame.ending, (phone.now() * hz) / 1000 - frame.tick)
      view.draw(frame)
    }
    raf = win.requestAnimationFrame(loop)
  }
  return {
    receive(data: unknown) {
      const next = data as Frame
      if (frame && (next.tick < frame.tick || (frame.winner && !next.winner))) return
      panel.hidden = false
      frame = next
      if (!raf) loop()
    },
    stop() {
      win.cancelAnimationFrame(raf)
      view.stop()
      panel.remove()
    },
  }
}

function controller(phone: Phone) {
  const panel = element(phone.root, 'div', 'penguin-pad')
  panel.hidden = true
  const canvas = element(panel, 'canvas', 'penguin-eyes')
  const view = display(canvas)
  const status = element(panel, 'span', 'read-title')
  status.setAttribute('role', 'status')
  const controls = element(panel, 'div', 'penguin-controls')
  const power = element(controls, 'button', 'penguin-power')
  power.type = 'button'
  power.hidden = true
  function usePower() {
    if (active() && frame?.weapon && !frame.powerQueued)
      phone.send({ type: 'power', epoch: frame.epoch, pickup: frame.pickup }, 'reliable')
  }
  power.onpointerdown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    usePower()
  }
  power.onclick = (e) => {
    if (e.detail === 0) usePower()
  }
  const win = phone.root.ownerDocument.defaultView!
  const events = new AbortController()
  const portrait = win.matchMedia('(orientation: portrait)')
  const keys = new Set<string>()
  let frame: Frame | undefined,
    paused = false,
    seq = 0,
    yaw = 0,
    raf = 0,
    previous = 0
  const active = () => frame && !paused && !frame.winner && !frame.players[frame.self!].out
  function transmit(fast = false) {
    if (!frame || !active()) return
    const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus))
    phone.send(
      {
        epoch: frame.epoch,
        seq: ++seq,
        yaw,
        fire: aim.id !== -1 || keys.has(' '),
        strafe: axis('d', 'a') || move.x,
        forward: axis('w', 's') || -move.y,
      },
      fast ? 'fast' : 'reliable',
    )
  }
  function stick(turn: boolean) {
    const pad = element(controls, 'button', 'penguin-stick')
    pad.type = 'button'
    pad.setAttribute('aria-label', turn ? 'Aim & throw' : 'Move')
    element(pad, 'span', 'penguin-ice')
    const cap = element(pad, 'span', 'penguin-grip')
    const s = { x: 0, y: 0, id: -1, reset }
    function reset() {
      s.id = -1
      s.x = s.y = 0
      cap.style.transform = ''
    }
    function drag(e: PointerEvent) {
      if (e.pointerId !== s.id) return
      const b = pad.getBoundingClientRect()
      // Undo the clockwise quarter-turn used by portrait-only browsers.
      const x = e.clientX - b.left - b.width / 2
      const y = e.clientY - b.top - b.height / 2
      const [dx, dy] = portrait.matches ? [y, -x] : [x, y]
      const d = Math.hypot(dx, dy),
        r = b.width * 0.32
      s.x = Math.abs(dx) < r * 0.12 ? 0 : dx / Math.max(d, r)
      s.y = turn || Math.abs(dy) < r * 0.12 ? 0 : dy / Math.max(d, r)
      cap.style.transform = 'translate(' + s.x * r + 'px,' + s.y * r + 'px)'
      transmit(e.type === 'pointermove')
    }
    pad.onpointerdown = (e) => {
      if (!active() || s.id !== -1 || e.button !== 0) return
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      s.id = e.pointerId
      drag(e)
    }
    pad.onpointermove = drag
    pad.onlostpointercapture =
      pad.onpointercancel =
      pad.onpointerup =
        (e) => {
          if (e.pointerId !== s.id) return
          reset()
          transmit()
        }
    return s
  }
  const move = stick(false),
    aim = stick(true)
  function clear() {
    keys.clear()
    move.reset()
    aim.reset()
  }
  function key(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    if (!active() || !['w', 'a', 's', 'd', 'arrowleft', 'arrowright', ' '].includes(k)) return
    e.preventDefault()
    if (e.repeat) return
    if (e.type === 'keydown') keys.add(k)
    else keys.delete(k)
    transmit()
  }
  win.addEventListener('keydown', key, { signal: events.signal })
  win.addEventListener('keyup', key, { signal: events.signal })
  function release() {
    clear()
    transmit()
  }
  win.addEventListener('blur', release, { signal: events.signal })
  portrait.addEventListener('change', release, { signal: events.signal })
  function loop(t: number) {
    raf = win.requestAnimationFrame(loop)
    const dt = Math.min(80, t - previous) / 1000
    previous = t
    if (!frame) return
    if (paused) {
      if (frame.tick === 0) view.draw(frame, yaw)
      return
    }
    const turn = Number(keys.has('arrowright')) - Number(keys.has('arrowleft')) || aim.x
    if (active() && turn) {
      const angle = yaw + turn * Math.abs(turn) * dt * 3.8
      yaw = Math.atan2(Math.sin(angle), Math.cos(angle))
      transmit(true)
    }
    if (frame.winner) frame.ending = Math.max(frame.ending, (phone.now() * hz) / 1000 - frame.tick)
    view.draw(frame, yaw)
  }
  return {
    receive(data: unknown) {
      const f = data as Frame
      if (frame && (frame.epoch > f.epoch || frame.tick > f.tick || (frame.winner && !f.winner))) return
      const self = f.players[f.self!]
      if (frame?.epoch !== f.epoch || self.out || f.winner) {
        clear()
        yaw = self.yaw
      }
      if (!frame) {
        panel.hidden = false
        raf = win.requestAnimationFrame(loop)
      }
      if (frame?.weapon !== f.weapon) power.hidden = !f.weapon
      frame = f
      controls.hidden = !!(self.out || f.winner)
      power.disabled = !!f.powerQueued
      if (f.weapon) {
        const label = (f.powerQueued ? 'Queued · ' : 'Use ') + weaponNames[f.weapon]
        setText(power, label)
      }
      const message = f.winner
        ? f.winner.name + ' wins'
        : self.out
          ? 'You fell in'
          : f.weapon
            ? weaponNames[f.weapon] + ' equipped'
            : f.tick - self.shot < f.reload
              ? 'Reloading…'
              : 'Snowball ready'
      setText(status, message)
    },
    paused(value: boolean) {
      paused = value
      clear()
    },
    stop() {
      win.cancelAnimationFrame(raf)
      events.abort()
      view.stop()
      panel.remove()
    },
  }
}
