import { ink } from '../Lettering'
import type { Phone, Round, Player } from '../types'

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
export function effect(r: Round, p: Player) {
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
export function penalty(r: Round, c: { baseIqLoss: number; iqLossGrowthPercentPerRound: number }) {
  const loss = Math.round((c.baseIqLoss * (100 + (r.roundNumber - 1) * c.iqLossGrowthPercentPerRound)) / 100)
  return () => {
    for (const p of r.players) p.stats.iq = Math.max(0, p.stats.iq - loss)
  }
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
  const columns = r.players.map((p, index) => {
    const lane = el(lanes, 'div', 'lane' + (p.id === r.genieId ? ' mo-genie' : ''))
    const number = el(lane, 'span', 'number')
    const scene = el(lane, 'div', 'scene')
    const status = el(lane, 'span', 'status', p.id === r.genieId ? 'Genie' : 'Human')
    const tag = el(lane, 'div', 'tag')
    const portrait = el(tag, 'i', 'portrait')
    const icons = ['slice', 'moon', 'planet', 'mars', 'saturn', 'eye', 'orange', 'lamp']
    portrait.style.backgroundImage = 'url(/art/' + icons[index] + '.webp)'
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
type PermissionAPI = { requestPermission?: () => Promise<string> }

// Touch is usable immediately. Never switch to sensor play on permission alone.
export function controls(phone: Phone, sensor: Sensor) {
  const root = el(phone.root, 'div', 'controls')
  const header = el(root, 'div', 'header')
  const value = el(header, 'span', 'value')
  el(header, 'span', 'star')
  const time = el(header, 'span', 'time')
  const pad = el(root, 'button', 'pad')
  pad.type = 'button'
  const help = el(root, 'div', 'help')
  const mode = el(root, 'button', 'mode', 'Enable motion')
  mode.type = 'button'
  const note = el(root, 'span', 'note', 'Touch controls active')
  let wanted = false,
    live = false,
    disposed = false,
    request = 0
  let watchdog: number | undefined
  const tilt = sensor.type === 'tilt'
  const api = (tilt ? window.DeviceOrientationEvent : window.DeviceMotionEvent) as PermissionAPI | undefined
  function touch(status: string) {
    wanted = live = false
    request++
    clearTimeout(watchdog)
    if (sensor.type === 'tilt') window.removeEventListener('deviceorientation', orient)
    else window.removeEventListener('devicemotion', motion)
    mode.textContent = 'Enable motion'
    note.textContent = status
  }
  function reading() {
    if (!wanted || disposed) return
    if (!live) {
      live = true
      mode.textContent = 'Use touch'
      note.textContent = 'Motion active'
    }
    clearTimeout(watchdog)
    watchdog = window.setTimeout(() => touch('Readings lost · touch active'), 2200)
  }
  function orient(e: DeviceOrientationEvent) {
    if (sensor.type === 'tilt' && sensor.read(e)) reading()
  }
  function motion(e: DeviceMotionEvent) {
    if (sensor.type === 'motion' && sensor.read(e)) reading()
  }
  mode.onclick = async () => {
    if (wanted) return touch('Touch controls active')
    if (!window.isSecureContext || !api) return touch('Motion unavailable · touch active')
    const token = ++request
    wanted = true
    mode.textContent = 'Use touch'
    note.textContent = 'Checking motion…'
    try {
      const permission = api.requestPermission ? await api.requestPermission() : 'granted'
      if (disposed || token !== request) return
      if (permission !== 'granted') return touch('Permission denied · touch active')
      watchdog = window.setTimeout(() => touch('No readings · touch active'), 2200)
      if (tilt) window.addEventListener('deviceorientation', orient)
      else window.addEventListener('devicemotion', motion)
    } catch {
      if (token === request) touch('Motion unavailable · touch active')
    }
  }
  return {
    root,
    pad,
    help,
    value,
    time,
    live: () => live,
    stop() {
      disposed = true
      touch('')
      root.remove()
    },
  }
}
