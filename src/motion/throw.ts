import type { Game } from '../types'
import { record } from '../messages'
import { penalty } from '../roundEffects'
import {
  check,
  clamp,
  clock,
  controls,
  effect,
  el,
  frame,
  numeric,
  letter,
  reducedMotion,
  scoreboard,
  vector,
  type XYZ,
} from './shared'

export function upward(a: XYZ, g: XYZ) {
  // Subtract linear acceleration to isolate the direction of gravity.
  const x = g.x - a.x,
    y = g.y - a.y,
    z = g.z - a.z
  return (a.x * x + a.y * y + a.z * z) / (Math.hypot(x, y, z) || 1)
}
// Let faster swipes keep gaining height without every brisk swipe
// immediately reaching the ceiling. Short flicks get less leverage.
export function swipePower(speed: number, travel: number, scale: number) {
  return (speed / Math.hypot(scale, speed)) * Math.sqrt(clamp(travel / 0.75, 0, 1))
}
function handset(root: HTMLElement) {
  return el(root, 'span', 'handset')
}

export type ThrowState = {
  max: number
  attempts: number
  used: number
  armed: boolean
  deadline: number
  height: number
}

export const phoneThrow: Game = {
  bestOf: 1,
  title: 'Phone Throw',
  wheelLabel: 'Throw',
  readyCue: ({ minigames }) =>
    minigames.phoneThrow.genieBoostPercentPerHuman > 0 ? 'The Genie gets extra height.' : undefined,
  instructions: 'Never release your phone. Tap Start, then swipe up or lift gently.',
  modifierOptions: () => [
    { id: 'wind', label: 'Tailwind · extra height' },
    { id: 'retry', label: 'Do-over · one extra attempt' },
  ],
  validate(o) {
    const c = o.minigames.phoneThrow
    const valid = check(
      'phoneThrow',
      c,
      [
        'attempts',
        'startWindowSeconds',
        'gestureWindowSeconds',
        'peakAccelerationMps2',
        'maxAccelerationMps2',
        'swipeScalePixelsPerSecond',
        'maxHeightMeters',
      ],
      ['genieBoostPercentPerHuman', 'boostPercentPerStrength', 'tailwindPercent'],
    )
    valid('attempts', Number.isSafeInteger(c.attempts))
    valid('maxAccelerationMps2', c.maxAccelerationMps2 > c.peakAccelerationMps2)
  },
  start(r) {
    const c = r.options.minigames.phoneThrow
    const board = scoreboard(r, 'throw', 'Keep hold of your phone!')
    const lanes = board.columns.map(({ scene, number, p, status }) => {
      const bonus = effect(r, p)
      const boost =
        Math.max(0, p.stats.strength - r.options.startingStats.strength) * c.boostPercentPerStrength +
        (p.id === r.genieId ? (r.players.length - 1) * c.genieBoostPercentPerHuman : 0) +
        (bonus === 'wind' ? c.tailwindPercent : 0)
      const body = handset(scene)
      letter(number, '0 m')
      return {
        p,
        number,
        status,
        body,
        max: c.maxHeightMeters * (1 + boost / 100),
        attempts: c.attempts + Number(bonus === 'retry'),
        used: 0,
        armed: false,
        deadline: c.startWindowSeconds * 1000,
        height: 0,
      }
    })
    const ceiling = Math.max(...lanes.map((l) => l.max))
    const windowSeconds = Math.max(c.startWindowSeconds, c.gestureWindowSeconds)
    let paused = false,
      ended = false,
      settleAt = Infinity
    function reconnect(id: string) {
      const l = lanes.find((l) => l.p.id === id)
      if (!l) return
      const { max, attempts, used, armed, deadline, height } = l
      r.send(id, { type: 'begin', max, attempts, used, armed, deadline, height } satisfies ThrowState & {
        type: 'begin'
      })
    }
    lanes.forEach((l) => reconnect(l.p.id))
    function recordAttempt(l: (typeof lanes)[number], height: number) {
      l.height = Math.max(l.height, height)
      l.armed = false
      l.used++
      l.deadline = r.now() + c.startWindowSeconds * 1000
      l.status.textContent = l.used === l.attempts ? (height ? 'Finished' : 'Time up') : 'Next try'
      letter(l.number, l.height.toFixed(2) + ' m')
      l.body.style.bottom = (37 * l.height) / ceiling + '%'
      if (lanes.every((lane) => lane.used === lane.attempts)) settleAt = r.now() + 1100
    }
    // A backgrounded controller may keep its connection alive while its
    // animation loop is suspended. Expire the attempt on the same game clock.
    function expire(l: (typeof lanes)[number]) {
      if (l.used === l.attempts || r.now() < l.deadline + 1000) return false
      recordAttempt(l, 0)
      reconnect(l.p.id)
      return true
    }
    const cancel = frame(() => {
      if (paused || ended) return
      lanes.forEach(expire)
      const now = r.now()
      const deadline = Math.max(0, ...lanes.map((l) => (l.used === l.attempts ? 0 : l.deadline)))
      board.update((deadline - now) / 1000, windowSeconds)
      if (now >= settleAt) {
        ended = true
        const best = Math.max(...lanes.map((l) => l.height))
        const leaders = lanes.filter((l) => l.height === best)
        const genie = leaders.some((l) => l.p.id === r.genieId)
        const tied = genie && leaders.length > 1
        r.result?.(best.toFixed(2) + ' m simulated height' + (tied ? ' · Coin flip' : ''))
        r.finish(genie && (!tied || r.random() < 0.5) ? 'genie' : 'humans', penalty(r, c))
      }
    })
    return {
      reconnect,
      input(id, m) {
        const l = lanes.find((l) => l.p.id === id)
        if (paused || ended || !l || !record(m) || m.attempt !== l.used || l.used >= l.attempts || expire(l))
          return
        if (m.type === 'arm' && !l.armed) {
          l.armed = true
          l.deadline = r.now() + c.gestureWindowSeconds * 1000
          l.status.textContent = 'Ready!'
        } else if (
          m.type === 'launch' &&
          numeric(m.height) &&
          m.height >= 0 &&
          m.height <= l.max &&
          (l.armed || m.height === 0)
        ) {
          recordAttempt(l, m.height)
        }
      },
      paused(v) {
        paused = v
      },
      stop() {
        ended = true
        cancel()
        board.remove()
      },
    }
  },
  controller(phone) {
    const c = phone.options.minigames.phoneThrow
    let started = false,
      paused = false,
      armed = false,
      deadline = 0,
      height = 0,
      max = 0,
      used = 0,
      attempts = c.attempts
    const attemptsSent: { type: string; attempt: number; height?: number }[] = []
    function send(m: (typeof attemptsSent)[number]) {
      attemptsSent.push(m)
      phone.send(m)
    }
    let suppressClick = false
    let peak = 0,
      swipe: { id: number; y: number; at: number; padHeight: number } | undefined
    const open = () => started && !paused && used < attempts
    const ui = controls(phone, {
      type: 'motion',
      read(e) {
        if (!vector(e.acceleration) || !vector(e.accelerationIncludingGravity)) return false
        if (open() && armed && phone.now() < deadline) {
          const a = upward(e.acceleration, e.accelerationIncludingGravity)
          if (a < peak && peak >= c.peakAccelerationMps2) launch(peak / c.maxAccelerationMps2)
          else peak = Math.max(peak, a)
        }
        return true
      },
    })
    ui.pad.classList.add('mo-launch')
    const body = handset(ui.pad)
    const call = el(ui.pad, 'span', 'call')
    function show() {
      const done = used >= attempts
      ui.pad.disabled = !open()
      letter(ui.value, height.toFixed(2) + ' m')
      letter(ui.time, done ? 'Best' : clock(started ? (deadline - phone.now()) / 1000 : c.startWindowSeconds))
      letter(
        call,
        done ? (height ? 'Launched' : 'Time up') : armed ? (ui.live() ? 'Lift' : 'Swipe up') : 'Start',
      )
      ui.help.textContent = done
        ? 'Best simulated height'
        : armed
          ? 'Hold on to your phone. Swipe up or lift gently.'
          : 'Hold on to your phone. Try ' +
            (used + 1) +
            ' of ' +
            attempts +
            ' · ' +
            c.gestureWindowSeconds +
            's to swipe or lift.'
      if (max > c.maxHeightMeters)
        ui.help.textContent += ' +' + Number(((max / c.maxHeightMeters - 1) * 100).toFixed(2)) + '% height.'
    }
    show()
    function launch(power: number) {
      if (!open()) return
      const score = max * clamp(power, 0, 1) ** 2
      send({ type: 'launch', attempt: used, height: score })
      used++
      peak = 0
      swipe = undefined
      armed = false
      height = Math.max(height, score)
      deadline = phone.now() + 1000 * c.startWindowSeconds
      show()
      if (score && !reducedMotion())
        body.animate?.(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(-32%) rotate(8deg)' },
            { transform: 'translateY(0)' },
          ],
          { duration: 650 },
        )
    }
    ui.pad.onclick = (e) => {
      if (suppressClick && e.detail > 0) return
      if (!open() || armed || phone.now() >= deadline) return
      armed = true
      deadline = phone.now() + 1000 * c.gestureWindowSeconds
      send({ type: 'arm', attempt: used })
      show()
    }
    ui.pad.onpointerdown = (e) => {
      suppressClick = false
      if (!open() || !armed || swipe) return
      // A host clock correction or a viewport resize must not change a swipe in progress.
      swipe = { id: e.pointerId, y: e.clientY, at: e.timeStamp, padHeight: ui.pad.clientHeight }
      ui.pad.setPointerCapture(e.pointerId)
    }
    ui.pad.onlostpointercapture = (e) => {
      if (swipe?.id === e.pointerId) swipe = undefined
    }
    ui.pad.onpointerup = (e) => {
      if (!open() || !armed || swipe?.id !== e.pointerId || phone.now() >= deadline) return
      const distance = swipe.y - e.clientY
      const speed = (distance * 1000) / Math.max(1, e.timeStamp - swipe.at)
      const travel = distance / swipe.padHeight
      swipe = undefined
      suppressClick = distance > 0
      if (distance > 0) launch(swipePower(speed, travel, c.swipeScalePixelsPerSecond))
    }
    const cancel = frame(() => {
      if (!open()) return
      if (phone.now() >= deadline) launch(0)
      else {
        letter(ui.time, clock((deadline - phone.now()) / 1000))
        if (armed) letter(call, ui.live() ? 'Lift' : 'Swipe up')
      }
    })
    return {
      receive(m) {
        if (
          !record(m) ||
          m.type !== 'begin' ||
          !numeric(m.attempts) ||
          !numeric(m.used) ||
          !numeric(m.max) ||
          !numeric(m.deadline) ||
          !numeric(m.height)
        )
          return
        started = true
        peak = 0
        swipe = undefined
        used = m.used
        attempts = m.attempts
        armed = m.armed === true
        max = m.max
        deadline = m.deadline
        height = m.height
        show()
      },
      paused(v) {
        paused = v
        swipe = undefined
        peak = 0
        show()
        // An in-flight action can be dropped while a different phone goes offline.
        if (!v) for (const m of attemptsSent) phone.send(m)
      },
      stop() {
        started = false
        cancel()
        ui.stop()
      },
    }
  },
}
