import type { Game, Side } from '../types'
import { record } from '../messages'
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
  acceleration,
  type XYZ,
} from './shared'
import { timed } from './timed'

// Learn the outward axis on the first strike. A negative return along that
// axis is never a new punch, even after a slow backswing past the reset.
export function detector(peak: number, reset: number, gap: number) {
  let axis: XYZ | undefined,
    last = -Infinity,
    lastSample = -Infinity,
    armed = true
  return {
    tap(ms: number) {
      if (ms - last < gap) return false
      last = ms
      return true
    },
    sample(v: XYZ, ms: number) {
      // Some sensors omit stationary samples entirely. Recover after a
      // quiet gap, but never count a continuous stream of high readings.
      if (ms - lastSample >= 1000) armed = true
      lastSample = ms
      const mag = Math.hypot(v.x, v.y, v.z)
      const projection = axis ? axis.x * v.x + axis.y * v.y + axis.z * v.z : mag
      if (mag < reset || projection < -reset) {
        armed = true
        return false
      }
      if (mag < peak || !armed) return false
      // A low-rate sensor can skip the zero crossing on the return.
      // Follow gradual grip changes without counting a backswing.
      if (axis && projection < mag * 0.35 && ms - last < 1000) return false
      if (!this.tap(ms)) return false
      armed = false
      axis = { x: v.x / mag, y: v.y / mag, z: v.z / mag }
      return true
    },
  }
}
function teamScores(scores: readonly number[], genieIndex: number) {
  const genie = scores[genieIndex]
  const humans = (scores.reduce((a, b) => a + b, 0) - genie) / (scores.length - 1)
  return { genie, humans }
}
export function averages(scores: number[], genieIndex: number, tie: () => Side) {
  const { genie, humans } = teamScores(scores, genieIndex)
  const winner: Side = humans === genie ? tie() : humans > genie ? 'humans' : 'genie'
  return {
    winner,
    summary:
      'Humans averaged ' +
      Number(humans.toFixed(2)) +
      ' punches · Genie ' +
      genie +
      (humans === genie ? ' · Coin flip' : ''),
  }
}

function target(root: HTMLElement) {
  return el(root, 'span', 'target')
}
function hit(node: HTMLElement) {
  if (reducedMotion()) return
  node.animate?.(
    [
      { transform: 'translateX(7%) rotate(6deg)' },
      { transform: 'translateX(-3%) rotate(-4deg)' },
      { transform: 'scale(1)' },
    ],
    { duration: 210 },
  )
}

export const punching: Game = {
  bestOf: 1,
  title: 'Punching',
  wheelLabel: 'Punch',
  readyCue({ minigames: { punching } }) {
    if (punching.genieAssistPercentPerHuman > 0 && punching.maxAssistPercent > 0)
      return 'The Genie can land quicker, lighter jabs.'
  },
  instructions: 'Grip firmly. Make short, gentle jabs. Don’t shake. Tap if interrupted.',
  modifierOptions: () => [
    { id: 'speed', label: 'Quick hands · shorter recovery' },
    { id: 'power', label: 'Featherweight · easier jabs and taps' },
  ],
  validate(o) {
    const c = o.minigames.punching
    const valid = check(
      'punching',
      c,
      ['durationSeconds', 'peakAccelerationMps2', 'resetAccelerationMps2', 'minPunchIntervalMs'],
      ['genieAssistPercentPerHuman', 'assistPercentPerStrength', 'maxAssistPercent', 'modifierAssistPercent'],
    )
    valid('resetAccelerationMps2', c.resetAccelerationMps2 < c.peakAccelerationMps2)
    valid('maxAssistPercent', c.maxAssistPercent < 100)
  },
  start(r) {
    const c = r.options.minigames.punching
    return timed(
      r,
      'punch',
      (scores, i) => {
        const { genie, humans } = teamScores(scores, i)
        return 'Genie ' + genie + ' vs Humans ' + Number(humans.toFixed(2))
      },
      (p) => {
        const assist =
          (p.id === r.genieId ? (r.players.length - 1) * c.genieAssistPercentPerHuman : 0) +
          Math.max(0, p.stats.strength - r.options.startingStats.strength) * c.assistPercentPerStrength
        const factor = (mod: string) =>
          1 -
          clamp(assist + (effect(r, p) === mod ? c.modifierAssistPercent : 0), 0, c.maxAssistPercent) / 100
        const recovery = factor('speed')
        const gap =
          c.minPunchIntervalMs * (effect(r, p) === 'power' ? (recovery + factor('power')) / 2 : recovery)
        return { gap, sensitivity: factor('power') }
      },
      (scene) => {
        const face = target(scene)
        let prev = 0
        return (score) => {
          if (score > prev) hit(face)
          prev = score
        }
      },
      (scores, i) => averages(scores, i, () => (r.random() < 0.5 ? 'humans' : 'genie')),
    )
  },
  controller(phone) {
    const c = phone.options.minigames.punching
    let count = 0,
      paused = false,
      done = false,
      started = false
    let strikes: ReturnType<typeof detector>
    const active = () => !paused && started && !done && phone.now() < c.durationSeconds * 1000
    const sample = acceleration()
    const ui = controls(phone, {
      type: 'motion',
      read(e) {
        const v = sample(e)
        if (!v) return false
        if (active() && strikes.sample(v, performance.now())) score()
        return true
      },
    })
    ui.pad.classList.add('mo-punchpad')
    const face = target(ui.pad)
    letter(el(ui.pad, 'span', 'call'), 'Punch!')
    letter(ui.value, '0 hits')
    letter(ui.time, clock(c.durationSeconds))
    ui.pad.disabled = true
    ui.help.textContent = 'Gentle jabs only. Tap if shaking opens a menu.'
    function score() {
      count++
      letter(ui.value, count === 1 ? '1 hit' : count + ' hits')
      hit(face)
      phone.send({ score: count, final: false }, 'fast')
    }
    ui.pad.onpointerdown = () => {
      if (active() && strikes.tap(performance.now())) score()
    }
    ui.pad.onclick = (e) => {
      if (e.detail === 0 && active() && strikes.tap(performance.now())) score()
    }
    const cancel = frame(() => {
      if (paused || !started || done) return
      const left = c.durationSeconds - phone.now() / 1000
      letter(ui.time, clock(left))
      if (left <= 0) {
        done = true
        ui.pad.disabled = true
        ui.help.textContent = 'Time! Waiting for the scores.'
        phone.send({ score: count, final: true })
      }
    })
    return {
      receive(m) {
        if (
          !record(m) ||
          m.type !== 'begin' ||
          !numeric(m.score) ||
          !numeric(m.sensitivity) ||
          !numeric(m.gap)
        )
          return
        count = m.score
        started = true
        done = m.final === true
        ui.pad.disabled = done
        letter(ui.value, count === 1 ? '1 hit' : count + ' hits')
        strikes = detector(
          c.peakAccelerationMps2 * m.sensitivity,
          c.resetAccelerationMps2 * m.sensitivity,
          m.gap,
        )
      },
      paused(v) {
        paused = v
        if (!v && done) phone.send({ score: count, final: true })
      },
      stop() {
        done = true
        cancel()
        ui.stop()
      },
    }
  },
}
