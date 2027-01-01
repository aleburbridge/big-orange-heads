import type { Phone } from '../../types'
import { element } from '../shared'
import { hz } from './simulation'
import type { Action, Control, Frame } from './types'

export function controller(phone: Phone) {
  const win = phone.root.ownerDocument.defaultView!
  const events = new AbortController()
  const { signal } = events
  const panel = element(phone.root, 'div', 'geen-pad')
  panel.hidden = true
  const header = element(panel, 'div', 'geen-hud')
  const role = element(header, 'strong', 'geen-role')
  const score = element(header, 'span', 'geen-score')
  const alive = element(header, 'span', 'geen-alive')
  const sprite = element(panel, 'span', 'geen-sprite')
  const flight = element(panel, 'progress', 'geen-fuel')
  flight.setAttribute('aria-label', 'Flight time')
  const status = element(panel, 'div', 'geen-status')
  status.setAttribute('role', 'status')
  const stick = element(panel, 'button', 'geen-stick')
  stick.type = 'button'
  const grip = element(stick, 'span', 'geen-grip')
  const buttons = element(panel, 'div', 'geen-actions')
  const help = element(panel, 'div', 'geen-keys')
  const keys = new Set<string>()
  const fingers = new Map<Action, number>()
  const actions = new Map<Action, HTMLButtonElement>()
  const axis = { x: 0, y: 0 }
  let pointer: number | undefined,
    latest: Frame | undefined,
    paused = false,
    seq = 0,
    genie = false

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
      y: genie ? vertical || axis.y : 0,
    }
    if (!genie) input.jumpHeld = held('jump')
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
  }
  function neutral() {
    clear()
    send()
  }

  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    const box = stick.getBoundingClientRect()
    const dx = (e.clientX - box.left - box.width / 2) / (box.width * 0.32)
    const dy = genie ? (e.clientY - box.top - box.height / 2) / (box.height * 0.32) : 0
    const len = Math.max(1, Math.hypot(dx, dy))
    axis.x = Math.abs(dx / len) < 0.12 ? 0 : dx / len
    axis.y = Math.abs(dy / len) < 0.12 ? 0 : dy / len
    grip.style.translate = axis.x * box.width * 0.32 + 'px ' + axis.y * box.height * 0.32 + 'px'
    send(undefined, e.type === 'pointermove' && !!(axis.x || axis.y))
  }
  stick.onpointerdown = (e) => {
    if (e.button !== 0 || pointer !== undefined || !live()) return
    e.preventDefault()
    stick.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    drag(e)
  }
  stick.onpointermove = drag
  stick.onpointercancel =
    stick.onlostpointercapture =
    stick.onpointerup =
      (e) => {
        if (pointer !== e.pointerId) return
        pointer = undefined
        axis.x = axis.y = 0
        grip.style.translate = ''
        send()
      }
  function button(action: Action, label: string) {
    const b = element(buttons, 'button', 'geen-' + action, label)
    b.type = 'button'
    actions.set(action, b)
    b.onpointerdown = (e) => {
      if (e.button !== 0 || !live() || held(action)) return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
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
    const action =
      e.code === 'Space' ? (genie ? 'dash' : 'jump') : !genie && e.code === 'KeyF' ? 'throw' : undefined
    const k = action || movement[e.code]
    if (!k || (!genie && (k === 'up' || k === 'down'))) return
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

  function text(node: HTMLElement, value: string) {
    if (node.textContent !== value) node.textContent = value
  }
  return {
    receive(data: unknown) {
      const f = data as Frame
      if (latest && (latest.epoch > f.epoch || latest.tick > f.tick || latest.winner)) return
      const me = f.players[f.self]
      if (!latest) {
        genie = me.genie
        panel.dataset.role = genie ? 'queen' : 'worker'
        role.textContent = genie ? 'Queen' : 'Worker'
        help.textContent = genie
          ? 'WASD or arrows to fly · Space to dash'
          : 'A / D to run · Space to jump · F to throw'
        flight.hidden = !genie
        stick.setAttribute('aria-label', genie ? 'Fly' : 'Move left or right')
        if (genie) button('dash', 'Dash')
        else {
          button('throw', 'Throw')
          button('jump', 'Jump')
        }
      }
      if (latest?.epoch !== f.epoch || me.out || f.winner) clear()
      latest = f
      // A fast pointermove can get lost just as the thumb stops moving.
      if (pointer !== undefined && (axis.x || axis.y)) send(undefined, true)
      panel.hidden = false
      if (genie) flight.value = me.flight
      else {
        // The phone holds the same first idle pose and uniform as this TV seat.
        const worker = f.self - Number(f.players.findIndex((p) => p.genie) < f.self)
        const row = 6 * (worker % 5) + Number(me.carrying)
        sprite.style.backgroundPositionY = (100 * row) / 29 + '%'
      }
      panel.classList.toggle('out', !!me.out)
      stick.disabled = !!(me.out || f.winner)
      for (const [action, b] of actions) {
        const waiting =
          action === 'throw' ? !me.carrying || !!me.cooldown : action === 'dash' && !!(me.dash || me.cooldown)
        b.disabled = stick.disabled
        b.classList.toggle('waiting', waiting)
      }
      text(score, f.score + ' / ' + f.goal)
      const left = f.players.filter((p) => !p.genie && !p.out).length
      text(alive, left + ' alive')
      text(status, feedback(f, me))
    },
    paused(value: boolean) {
      paused = value
      clear()
    },
    stop() {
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
    if (me.cooldown) return 'Recovering'
    return me.flight <= 0 ? 'Land to recharge' : 'Dash ready'
  }
  if (me.carrying) return me.cooldown ? 'Throw in ' + (me.cooldown / hz).toFixed(1) + 's' : 'Berry in hand'
  return me.protection ? 'Shielded' : 'Find a berry'
}
