import type { Phone } from '../../types'
import { colors } from '../../colors'
import { element } from '../shared'
import type { Frame } from './match'

export function controller(phone: Phone) {
  const panel = element(phone.root, 'div', 'tt-pad')
  panel.hidden = true
  const meters = element(panel, 'div', 'tt-meters')
  const hp = element(meters, 'strong', 'tt-health')
  const status = element(meters, 'strong', 'tt-status')
  const sticks = element(panel, 'div', 'tt-sticks')
  let last: Frame | undefined,
    paused = false,
    seq = 0,
    jumpSeq = 0,
    jumping = false,
    jumpPointer = -1
  const keys = new Set<string>()
  const win = phone.root.ownerDocument.defaultView!
  const signal = new AbortController()
  function transmit(fast = false) {
    if (!last || last.winner || paused || last.wait) return
    const left = keys.has('a') || keys.has('arrowleft'),
      right = keys.has('d') || keys.has('arrowright')
    const move = left || right ? Number(right) - Number(left) : walk.x
    const jump = keys.has('w') || keys.has('arrowup') || keys.has(' ') || jumpPointer !== -1
    seq++
    if (jump && !jumping) jumpSeq = seq
    jumping = jump
    phone.send(
      { epoch: last.epoch, seq, move, jump, jumpSeq, ax: aim.x, ay: aim.y },
      fast ? 'fast' : 'reliable',
    )
  }
  function stick(title: string, horizontal = false) {
    const wrap = element(sticks, 'div', 'tt-stick')
    const pad = element(wrap, 'div', 'tt-base')
    pad.setAttribute('aria-label', title)
    const cap = element(pad, 'div', 'tt-cap')
    element(wrap, 'b', '', title)
    const s = { wrap, x: 0, y: 0, id: -1, reset }
    let origin = 0
    function reset() {
      s.id = -1
      s.x = s.y = 0
      cap.style.transform = ''
    }
    function drag(e: PointerEvent) {
      if (e.pointerId !== s.id) return
      const b = pad.getBoundingClientRect()
      const radius = b.width * 0.32
      if (horizontal) origin = Math.max(e.clientX - radius, Math.min(origin, e.clientX + radius))
      const x = e.clientX - (horizontal ? origin : b.left + b.width / 2),
        y = horizontal ? 0 : e.clientY - b.top - b.height / 2
      const d = Math.hypot(x, y)
      const scale = 1 / Math.max(radius, d)
      const wasActive = !!(s.x || s.y)
      s.x = d < radius * 0.2 ? 0 : x * scale
      s.y = d < radius * 0.2 ? 0 : y * scale
      cap.style.transform = 'translate(' + s.x * radius + 'px,' + s.y * radius + 'px)'
      transmit(e.type === 'pointermove' && wasActive && !!(s.x || s.y))
    }
    pad.onpointerdown = (e) => {
      if (paused || last?.winner || last?.wait || e.button !== 0 || s.id !== -1) return
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      const rect = pad.getBoundingClientRect()
      origin = rect.left + rect.width / 2
      s.id = e.pointerId
      drag(e)
    }
    pad.onpointermove = drag
    pad.onlostpointercapture =
      pad.onpointerup =
      pad.onpointercancel =
        (e) => {
          if (e.pointerId !== s.id) return
          reset()
          transmit()
        }
    return s
  }
  const walk = stick('Left / Right', true),
    aim = stick('Aim + fire')
  const leap = element(sticks, 'button', 'tt-jump', 'Jump')
  leap.onpointerdown = (e) => {
    if (!last || paused || last.winner || last.wait || jumpPointer !== -1 || e.button !== 0) return
    e.preventDefault()
    leap.setPointerCapture(e.pointerId)
    jumpPointer = e.pointerId
    transmit()
  }
  leap.onpointerup =
    leap.onlostpointercapture =
    leap.onpointercancel =
      (e) => {
        if (e.pointerId !== jumpPointer) return
        jumpPointer = -1
        transmit()
      }
  const hint = element(panel, 'span', 'tt-hint')
  function clear() {
    jumping = false
    jumpSeq = 0
    jumpPointer = -1
    walk.reset()
    aim.reset()
    keys.clear()
  }
  function key(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    if (
      !last ||
      paused ||
      last.winner ||
      last.wait ||
      e.repeat ||
      !['w', 'a', 'd', ' ', 'arrowup', 'arrowleft', 'arrowright'].includes(k)
    )
      return
    e.preventDefault()
    if (e.type === 'keydown') keys.add(k)
    else keys.delete(k)
    transmit()
  }
  win.addEventListener('keydown', key, { signal: signal.signal })
  win.addEventListener('keyup', key, { signal: signal.signal })
  win.addEventListener(
    'blur',
    () => {
      clear()
      transmit()
    },
    { signal: signal.signal },
  )
  return {
    receive(data: unknown) {
      const f = data as Frame
      if (last && (last.epoch > f.epoch || (last.epoch === f.epoch && last.tick > f.tick))) return
      if (last?.winner && !f.winner) return
      if (last?.epoch !== f.epoch || f.winner) clear()
      last = f
      panel.hidden = false
      panel.style.setProperty('--seat', f.genie ? '#8bf5ae' : colors[f.index])
      if (f.winner) {
        status.textContent = f.winner === 'genie' ? 'Genie wins' : 'Humans win'
        hint.textContent = f.outcome ?? ''
        panel.classList.add('tt-result')
        return
      }
      panel.classList.toggle('tt-genie', f.genie)
      hp.textContent = 'Health: ' + f.hp + '/' + f.maxHp
      meters.style.setProperty('--health', (100 * Math.max(0, f.hp)) / f.maxHp + '%')
      if (f.genie) meters.style.setProperty('--ammo', (f.capacity ? (100 * f.ammo) / f.capacity : 100) + '%')
      aim.wrap.hidden = !f.genie
      sticks.style.opacity = f.wait ? '.42' : '1'
      status.textContent = f.wait
        ? 'Respawn in ' + Math.ceil(f.wait / 60)
        : f.genie
          ? f.weapon + ' · ' + (f.ammo || '∞')
          : 'Zombie ' + (f.index + 1) + ' · ' + f.hp + ' HP'
      hint.textContent = f.genie
        ? f.hasKey
          ? 'Reach the green exit'
          : 'Find the yellow keycard'
        : (f.name ?? 'Zombie') +
          ' · ' +
          (f.protected ? 'Shield · ' : '') +
          (f.tx < f.x ? '← Genie' : 'Genie →')
    },
    paused(value: boolean) {
      paused = value
      clear()
    },
    stop() {
      signal.abort()
      panel.remove()
    },
  }
}
