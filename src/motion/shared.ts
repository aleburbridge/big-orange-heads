import { access, statusText } from './access'
import { ink } from '../Lettering'
import type { Phone, Round, RoundPlayer } from '../types'

export function el<K extends keyof HTMLElementTagNameMap>(root: HTMLElement, tag: K, cls: string, text = '') {
  const node = document.createElement(tag)
  node.className = 'mo-' + cls
  node.textContent = text
  root.append(node)
  return node
}
// Don't rebuild the cut-paper numbers every animation frame.
const rendered = new WeakMap<HTMLElement, string>()
export function letter(node: HTMLElement, text: string) {
  if (rendered.get(node) === text) return
  rendered.set(node, text)
  ink(node, text)
}
export function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const numeric = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
export function frame(update: () => void) {
  // Some browsers suspend animation frames while still servicing the data
  // channel. Keep the final score/deadline check alive on a slower timer.
  let stopped = false
  let lastFrame = performance.now()
  const fallback = setInterval(() => {
    if (!stopped && performance.now() - lastFrame >= 200) update()
  }, 200)
  function tick() {
    lastFrame = performance.now()
    update()
    if (!stopped) id = requestAnimationFrame(tick)
  }
  let id = requestAnimationFrame(tick)
  return () => {
    stopped = true
    clearInterval(fallback)
    cancelAnimationFrame(id)
  }
}
export function effect(r: Round, p: RoundPlayer) {
  return r.modifier?.side === (r.genieId === p.id ? 'genie' : 'humans') ? r.modifier.id : ''
}
export function check(game: string, settings: Record<string, number>, positive: string[], zeroOK: string[]) {
  function valid(key: string, ok: boolean) {
    if (!ok) throw Error('Invalid option minigames.' + game + '.' + key)
  }
  for (const key of positive) valid(key, numeric(settings?.[key]) && settings[key] > 0)
  for (const key of ['baseIqLoss', 'iqLossGrowthPercentPerRound', ...zeroOK])
    valid(key, numeric(settings?.[key]) && settings[key] >= 0)
  valid('baseIqLoss', Number.isSafeInteger(settings.baseIqLoss))
  return valid
}
export function clock(seconds: number) {
  return Math.max(0, seconds).toFixed(1) + 's'
}

// Keep seats in a stable order, wrapping larger groups onto two rows.
export function scoreboard(r: Round, kind: 'throw' | 'spill' | 'punch', label: string) {
  const root = el(r.screen, 'div', 'board mo-' + kind)
  const header = el(root, 'div', 'heading')
  const title = el(header, 'span', 'title')
  ink(title, { throw: 'Highest Toss', punch: 'Team Average', spill: 'Fullest Glass' }[kind], 'sky')
  const time = el(header, 'span', 'time')
  const track = el(root, 'div', 'track')
  const fill = el(track, 'div', 'bar')
  const lanes = el(root, 'div', 'lanes')
  const count = r.players.length
  lanes.style.gridTemplateColumns =
    'repeat(' + (count <= 4 ? count : Math.ceil(count / 2)) + ', minmax(0, 1fr))'
  const columns = r.players.map((p) => {
    const lane = el(lanes, 'div', 'lane' + (p.id === r.genieId ? ' mo-genie' : ''))
    const number = el(lane, 'span', 'number')
    const scene = el(lane, 'div', 'scene')
    const status = el(lane, 'span', 'status', p.id === r.genieId ? 'Genie' : 'Human')
    const tag = el(lane, 'div', 'tag')
    el(tag, 'i', 'portrait')
    const name = el(tag, 'span', 'name')
    if (p.name.length <= 10 && /^[A-Za-z0-9 ]+$/.test(p.name)) {
      letter(name, p.name)
      name.style.fontSize = Math.min(13, 76 / p.name.length) + 'cqw'
    } else name.textContent = p.name
    name.title = p.name
    return { p, number, scene, status }
  })
  const objective = el(root, 'div', 'objective')
  letter(objective, label)
  return {
    columns,
    objective,
    update(seconds: number, total: number) {
      letter(time, clock(seconds))
      fill.style.width = clamp((seconds / total) * 100, 0, 100) + '%'
    },
    remove: () => root.remove(),
  }
}

export type XYZ = { x: number; y: number; z: number }
export function vector(value: DeviceMotionEventAcceleration | null): value is XYZ {
  return !!value && numeric(value.x) && numeric(value.y) && numeric(value.z)
}

type Sensor =
  | { type: 'tilt'; read: (e: DeviceOrientationEvent) => boolean }
  | { type: 'motion'; read: (e: DeviceMotionEvent) => boolean }
// Prefer gravity-free readings. Some devices only supply the raw accelerometer.
export function acceleration() {
  let baseline: XYZ | undefined
  return (e: DeviceMotionEvent) => {
    const raw = e.accelerationIncludingGravity
    if (vector(e.acceleration)) return e.acceleration
    if (!vector(raw)) return
    if (!baseline) {
      // A quiet sensor may deliver its first sample during the lift itself.
      // Start with gravity in the measured direction, preserving excess force.
      const magnitude = Math.hypot(raw.x, raw.y, raw.z)
      if (magnitude < 1) return
      const scale = 9.81 / magnitude
      baseline = { x: raw.x * scale, y: raw.y * scale, z: raw.z * scale }
    }
    const v = { x: raw.x - baseline.x, y: raw.y - baseline.y, z: raw.z - baseline.z }
    for (const k of ['x', 'y', 'z'] as const) baseline[k] += v[k] * 0.08
    return v
  }
}

export function controls(phone: Phone, sensor: Sensor, motionOnly = false) {
  const root = el(phone.root, 'div', 'controls')
  const header = el(root, 'div', 'header')
  const value = el(header, 'span', 'value')
  el(header, 'span', 'star')
  const time = el(header, 'span', 'time')
  const pad = el(root, 'button', 'pad')
  pad.type = 'button'
  const help = el(root, 'div', 'help')
  const mode = el(root, 'button', 'mode')
  const modeLabel = el(mode, 'span', 'mode-label', 'Enable motion')
  mode.type = 'button'
  const note = el(root, 'span', 'note')
  note.setAttribute('role', 'status')
  let live = false,
    request = 0,
    waiting: number | undefined
  function retryOnGesture() {
    void enable(true)
  }
  function clear() {
    window.removeEventListener('click', retryOnGesture)
    request++
    live = false
    clearTimeout(waiting)
    window.removeEventListener('deviceorientation', orient)
    window.removeEventListener('devicemotion', motion)
    modeLabel.textContent = 'Enable motion'
    mode.disabled = false
  }
  function reading() {
    if (live) return
    live = true
    clearTimeout(waiting)
    modeLabel.textContent = motionOnly ? 'Motion only' : 'Use touch'
    mode.disabled = motionOnly
    note.textContent = 'Motion active'
  }
  function orient(e: DeviceOrientationEvent) {
    if (sensor.type === 'tilt' && sensor.read(e)) reading()
  }
  function motion(e: DeviceMotionEvent) {
    if (sensor.type === 'motion' && sensor.read(e)) reading()
  }
  async function enable(gesture: boolean) {
    clear()
    const token = request
    note.textContent = 'Checking motion…'
    const status = await access(sensor.type, gesture)
    if (token !== request) return
    if (status !== 'granted') {
      // A reload can reclaim a seat without the Join gesture. The next
      // Ready click can then renew the iOS grant in this document.
      if (status === 'retry') window.addEventListener('click', retryOnGesture, { once: true })
      note.textContent = statusText[status] + (motionOnly ? ' · Lift required' : ' · Touch active')
      return
    }
    // A stationary phone may emit no events for seconds. Stay subscribed.
    waiting = window.setTimeout(() => {
      note.textContent = motionOnly ? 'No readings yet · Move gently' : 'No readings yet · Touch available'
    }, 3000)
    if (sensor.type === 'tilt') window.addEventListener('deviceorientation', orient)
    else window.addEventListener('devicemotion', motion)
  }
  mode.onclick = () => {
    if (!live) return enable(true)
    clear()
    note.textContent = 'Touch active'
  }
  void enable(false)
  return {
    root,
    pad,
    help,
    value,
    time,
    live: () => live,
    stop() {
      clear()
      root.remove()
    },
  }
}
