import type { Phone } from '../../types'
import { element, setText } from '../shared'
import { hz } from './physics'
import { monitor } from './monitor'
import type { Action, Control, Frame } from './types'

export function controller(phone: Phone) {
  const win = phone.root.ownerDocument.defaultView!
  const events = new AbortController()
  const { signal } = events
  const panel = element(phone.root, 'div', 'geen-pad')
  panel.hidden = true
  const canvas = element(panel, 'canvas', 'geen-monitor')
  canvas.setAttribute('aria-label', 'Live arena')
  let screen: ReturnType<typeof monitor> | undefined
  const header = element(panel, 'div', 'geen-hud')
  const score = element(header, 'span', 'geen-score')
  const alive = element(header, 'span', 'geen-alive')
  const flight = element(header, 'progress', 'geen-fuel')
  flight.setAttribute('aria-label', 'Flight time')
  flight.value = 0
  const status = element(panel, 'div', 'geen-status')
  status.setAttribute('role', 'status')
  const stick = element(panel, 'button', 'geen-stick')
  stick.type = 'button'
  const hint = element(stick, 'span', 'geen-hint')
  const ring = element(stick, 'span', 'geen-ring')
  const grip = element(ring, 'span', 'geen-grip')
  const buttons = element(panel, 'div', 'geen-actions')
  const help = element(panel, 'div', 'geen-keys')
  const keys = new Set<string>()
  const fingers = new Map<Action, number>()
  const actions = new Map<Action, HTMLButtonElement>()
  const axis = { x: 0, y: 0 }
  let pointer: { id: number; x: number; y: number; reach: number } | undefined,
    latest: Frame | undefined,
    paused = false,
    seq = 0,
    genie = false,
    canFly = false

  function live() {
    return latest && !paused && !latest.winner && !latest.players[latest.self].out
  }
  function held(action: Action) {
    return fingers.has(action) || keys.has(action)
  }
  function send(action?: Action, fast = false) {
    if (!latest || !live()) return
    const horizontal = Number(keys.has('right')) - Number(keys.has('left'))
    const vertical = Number(keys.has('down')) - Number(keys.has('up'))
    const input: Control = {
      seq: ++seq,
      epoch: latest.epoch,
      x: horizontal || axis.x,
      y: canFly ? vertical || axis.y : 0,
    }
    if (!canFly) input.jumpHeld = held('jump')
    if (action) input.action = action
    phone.send(input, fast ? 'fast' : 'reliable')
  }
  function clear() {
    keys.clear()
    fingers.clear()
    for (const button of actions.values()) button.classList.remove('held')
    pointer = undefined
    axis.x = axis.y = 0
    grip.style.translate = ''
    stick.classList.remove('held')
  }
  function neutral() {
    clear()
    send()
  }

  function drag(e: PointerEvent) {
    if (!pointer || e.pointerId !== pointer.id) return
    const { reach } = pointer
    const dx = (e.clientX - pointer.x) / reach
    const dy = canFly ? (e.clientY - pointer.y) / reach : 0
    // Follow long drags so reversing direction only takes a short thumb movement.
    const distance = Math.hypot(dx, dy)
    if (distance > 1) {
      pointer.x = e.clientX - (dx / distance) * reach
      if (canFly) pointer.y = e.clientY - (dy / distance) * reach
    }
    ring.style.left = pointer.x + 'px'
    ring.style.top = pointer.y + 'px'
    const gain = distance <= 0.14 ? 0 : Math.min(1, (distance - 0.14) / 0.86) / distance
    const x = dx * gain,
      y = dy * gain
    if (e.type === 'pointermove' && axis.x === x && axis.y === y) return
    axis.x = x
    axis.y = y
    grip.style.translate = x * reach + 'px ' + y * reach + 'px'
    send(undefined, e.type === 'pointermove' && !!(axis.x || axis.y))
  }
  stick.onpointerdown = (e) => {
    if (e.button !== 0 || pointer !== undefined || !live()) return
    e.preventDefault()
    stick.setPointerCapture(e.pointerId)
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, reach: ring.offsetWidth * 0.28 }
    stick.classList.add('held')
    drag(e)
  }
  stick.onpointermove = drag
  stick.onpointercancel =
    stick.onlostpointercapture =
    stick.onpointerup =
      (e) => {
        if (pointer?.id !== e.pointerId) return
        pointer = undefined
        axis.x = axis.y = 0
        grip.style.translate = ''
        stick.classList.remove('held')
        send()
      }
  function button(action: Action, label: string, zone: boolean) {
    const b = element(buttons, 'button', 'geen-' + action)
    b.type = 'button'
    b.setAttribute('aria-label', label)
    b.classList.add(zone ? 'geen-zone' : 'geen-corner')
    element(b, 'span', action === 'jump' ? 'geen-hint' : 'geen-disc', label)
    actions.set(action, b)
    b.onpointerdown = (e) => {
      if (e.button !== 0 || !live() || held(action)) return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      if (action === 'jump') {
        const box = b.getBoundingClientRect()
        b.style.setProperty('--press-x', e.clientX - box.left + 'px')
        b.style.setProperty('--press-y', e.clientY - box.top + 'px')
      }
      fingers.set(action, e.pointerId)
      b.classList.add('held')
      send(action)
    }
    b.onpointercancel =
      b.onlostpointercapture =
      b.onpointerup =
        (e) => {
          if (fingers.get(action) !== e.pointerId) return
          fingers.delete(action)
          b.classList.toggle('held', held(action))
          if (action === 'jump') send()
        }
    b.onclick = (e) => {
      if (e.detail === 0) send(action)
    }
  }
  panel.oncontextmenu = (e) => e.preventDefault()

  const movement: Record<string, string> = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
  }
  function onKey(e: KeyboardEvent) {
    if (!live() || (e.type === 'keydown' && (e.altKey || e.ctrlKey || e.metaKey))) return
    let action: Action | undefined
    if (e.code === 'Space') action = genie ? 'dash' : canFly ? 'throw' : 'jump'
    if (!genie && e.code === 'KeyF') action = 'throw'
    if (genie && !canFly && movement[e.code] === 'up') action = 'jump'
    const k = action || movement[e.code]
    if (!k || (!canFly && (k === 'up' || k === 'down'))) return
    e.preventDefault()
    if (e.repeat) return
    const down = e.type === 'keydown'
    if (down) keys.add(k)
    else keys.delete(k)
    if (action) actions.get(action)?.classList.toggle('held', held(action))
    send(down ? action : undefined)
  }
  win.addEventListener('keydown', onKey, { signal })
  win.addEventListener('keyup', onKey, { signal })
  win.addEventListener('blur', neutral, { signal })
  win.matchMedia('(orientation: portrait)').addEventListener('change', neutral, { signal })
  phone.root.ownerDocument.addEventListener('visibilitychange', neutral, { signal })

  return {
    receive(data: unknown) {
      const f = data as Frame
      if (latest && (latest.epoch > f.epoch || latest.tick > f.tick || latest.winner)) return
      const me = f.players[f.self]
      if (!latest) {
        screen = monitor(canvas, f)
        if (paused) screen.paused(true)
        genie = me.genie
        canFly = genie ? f.twist !== 'grounded' : me.winged
        panel.dataset.role = genie ? 'queen' : 'worker'
        help.textContent = canFly
          ? genie
            ? 'WASD or arrows to fly · Space to dash'
            : 'Hold W or ↑ to fly · Space to throw'
          : genie
            ? 'A / D to run · W to jump · Space to dash'
            : 'A / D to run · Space to jump · F to throw'
        flight.hidden = !me.winged
        stick.setAttribute('aria-label', canFly ? 'Fly' : 'Move left or right')
        hint.textContent = me.winged ? 'Drag up to fly' : canFly ? 'Drag to fly' : 'Drag to run'
        if (!canFly) button('jump', 'Jump', true)
        if (genie) button('dash', 'Dash', canFly)
        else button('throw', 'Throw', canFly)
      }
      if (latest) screen?.receive(f)
      if (latest?.epoch !== f.epoch || me.out || f.winner) clear()
      latest = f
      // A fast pointermove can get lost just as the thumb stops moving.
      if (pointer !== undefined && (axis.x || axis.y)) send(undefined, true)
      panel.hidden = false
      if (me.winged && flight.value !== me.flight) flight.value = me.flight
      panel.classList.toggle('out', !!me.out)
      stick.disabled = !!(me.out || f.winner)
      for (const [action, b] of actions) {
        const waiting = action === 'throw' ? !me.carrying || !!me.cooldown : action === 'dash' && !me.charges
        if (action === 'dash' && me.capacity > 1) {
          setText(b.firstElementChild as HTMLElement, 'Dash ' + me.charges)
          b.setAttribute('aria-label', 'Dash, ' + me.charges + ' of ' + me.capacity + ' charges')
        }
        b.disabled = stick.disabled
        b.classList.toggle('waiting', waiting)
      }
      setText(score, f.score + ' / ' + f.goal)
      const left = f.players.filter((p) => !p.genie && !p.out).length
      setText(alive, left + ' alive')
      // Keep routine feedback available to screen readers without covering the arena.
      status.classList.toggle(
        'quiet',
        !f.winner && !me.out && !me.protection && !(me.winged && me.flight <= 0),
      )
      setText(status, feedback(f, me))
    },
    paused(value: boolean) {
      paused = value
      screen?.paused(value)
      clear()
    },
    stop() {
      screen?.stop()
      events.abort()
      panel.remove()
    },
  }
}

function feedback(f: Frame, me: Frame['players'][number]) {
  if (f.winner) return f.winner === 'genie' ? 'Queen wins' : 'Workers win'
  if (me.out) return 'Back in ' + Math.ceil(me.out / hz) + 's'
  if (me.genie) {
    if (me.dash) return 'Dashing'
    if (!me.charges) return 'Recovering'
    return ''
  }
  if (me.winged && me.flight <= 0) return 'Land to recharge'
  if (me.carrying) return me.cooldown ? 'Throw in ' + (me.cooldown / hz).toFixed(1) + 's' : 'Berry in hand'
  return me.protection ? 'Shielded' : 'Find a berry'
}
