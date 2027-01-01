import type { Game } from '../types'
import { record } from '../messages'
import { check, clamp, clock, controls, reducedMotion, effect, el, frame, numeric, letter } from './shared'
import { timed } from './timed'

export function liquid(amount: number, degrees: number, tolerance: number, rate: number, ms: number) {
  return Math.max(0, amount - (Math.max(0, degrees - tolerance) * rate * ms) / 1000)
}
export function tilt(beta: number, gamma: number, rotation: number) {
  const rad = Math.PI / 180
  const x = Math.sin(gamma * rad) * Math.cos(beta * rad),
    y = Math.sin(beta * rad)
  const angle = rotation * rad
  return {
    x: (x * Math.cos(angle) + y * Math.sin(angle)) / rad,
    y: (y * Math.cos(angle) - x * Math.sin(angle)) / rad,
    degrees: Math.acos(clamp(Math.cos(beta * rad) * Math.cos(gamma * rad), -1, 1)) / rad,
  }
}

function glass(root: HTMLElement) {
  const cup = el(root, 'span', 'cup')
  const gauge = el(root, 'span', 'gauge')
  const fill = el(gauge, 'span', 'volume')
  let previous = 100
  return (amount: number, angle = 0) => {
    if (amount < previous && amount > 0 && !reducedMotion()) {
      cup.classList.toggle('mo-dripping', true)
      cup.style.setProperty('--rim', angle < 0 ? '15%' : '85%')
    } else cup.classList.toggle('mo-dripping', false)
    previous = amount
    fill.style.width = amount + '%'
    cup.style.rotate = clamp(angle, -35, 35) + 'deg'
  }
}
export const dontSpill: Game = {
  bestOf: 1,
  title: 'Don’t Spill',
  wheelLabel: 'Liquid',
  readyCue: ({ minigames }) =>
    minigames.dontSpill.genieDegreesPerHuman > 0 ? 'The Genie can tilt farther.' : undefined,
  instructions: 'Tilt to follow the moving ring. Start in a comfortable position.',
  modifierOptions: () => [
    { id: 'lip', label: 'Taller rim · more tilt allowed' },
    { id: 'syrup', label: 'Thick juice · slower spills' },
  ],
  validate(o) {
    const c = o.minigames.dontSpill
    const valid = check(
      'dontSpill',
      c,
      [
        'durationSeconds',
        'spillPercentPerSecondPerExcessDegree',
        'touchDriftDegrees',
        'touchDriftPeriodSeconds',
      ],
      [
        'tiltToleranceDegrees',
        'genieDegreesPerHuman',
        'degreesPerStrength',
        'extraToleranceDegrees',
        'spillReductionPercent',
      ],
    )
    valid('spillReductionPercent', c.spillReductionPercent <= 100)
  },
  start(r) {
    const c = r.options.minigames.dontSpill
    return timed(
      r,
      'spill',
      'Follow the moving ring',
      (p) => {
        const bonus = effect(r, p)
        const cheat = p.id === r.genieId ? (r.players.length - 1) * c.genieDegreesPerHuman : 0
        return {
          tolerance:
            c.tiltToleranceDegrees +
            cheat +
            Math.max(0, p.stats.strength - r.options.startingStats.strength) * c.degreesPerStrength +
            (bonus === 'lip' ? c.extraToleranceDegrees : 0),
          rate:
            c.spillPercentPerSecondPerExcessDegree *
            (bonus === 'syrup' ? 1 - c.spillReductionPercent / 100 : 1),
        }
      },
      glass,
      (scores, i) => {
        const best = Math.max(...scores)
        const tied = scores[i] === best && scores.some((v, j) => i !== j && v === best)
        const winner = scores[i] === best && (!tied || r.random() < 0.5) ? 'genie' : 'humans'
        return { winner, summary: best.toFixed(2) + '% juice left' + (tied ? ' · Coin flip' : '') }
      },
    )
  },
  controller(phone) {
    const c = phone.options.minigames.dontSpill,
      end = c.durationSeconds * 1000
    let amount = 100,
      tolerance = c.tiltToleranceDegrees,
      rate = c.spillPercentPerSecondPerExcessDegree
    type Pose = { beta: number; gamma: number; angle: number }
    let reading: Pose | undefined,
      neutral: Pose | undefined,
      paused = false,
      started = false,
      done = false,
      last = 0,
      sent = 0
    let offsetX = 0,
      offsetY = 0,
      drag: { id: number; x: number; y: number; scale: number } | undefined
    const ui = controls(phone, {
      type: 'tilt',
      read(e) {
        if (!numeric(e.beta) || !numeric(e.gamma)) return false
        reading = {
          beta: e.beta,
          gamma: e.gamma,
          angle: window.screen.orientation?.angle ?? Number(window.orientation ?? 0),
        }
        if (!started || paused || neutral?.angle !== reading.angle) neutral = reading
        return true
      },
    })
    letter(ui.time, clock(c.durationSeconds))
    ui.pad.classList.add('mo-balance')
    ui.pad.setAttribute('aria-label', 'Tilt or drag to follow the ring')
    const draw = glass(ui.pad)
    const ring = el(ui.pad, 'div', 'ring')
    const dot = el(ui.pad, 'div', 'dot')
    const span = () => c.touchDriftDegrees + tolerance + 1
    const scale = () =>
      Math.min(
        (Math.min(ui.pad.clientWidth, ui.pad.clientHeight) * 0.42) / span(),
        (ui.pad.clientHeight * 0.14) / Math.max(1, tolerance),
      )
    ui.pad.onpointerdown = (e) => {
      if (drag || paused || !started || done || ui.live()) return
      const size = scale()
      if (!size) return
      ui.pad.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX - offsetX * size, y: e.clientY - offsetY * size, scale: size }
    }
    ui.pad.onpointermove = (e) => {
      if (drag?.id !== e.pointerId || paused || done || ui.live()) return
      offsetX = clamp((e.clientX - drag.x) / drag.scale, -span(), span())
      offsetY = clamp((e.clientY - drag.y) / drag.scale, -span(), span())
    }
    ui.pad.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) drag = undefined
    }
    ui.pad.onkeydown = (e) => {
      if (paused || !started || done || ui.live()) return
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      if (!dx && !dy) return
      e.preventDefault()
      offsetX = clamp(offsetX + dx * 2, -span(), span())
      offsetY = clamp(offsetY + dy * 2, -span(), span())
    }
    const cancel = frame(() => {
      if (paused || done || !started) return
      // A delayed host snapshot can move the phone's clock estimate backwards.
      const now = Math.min(end, Math.max(last, phone.now()))
      const t = (2 * Math.PI * now) / 1000 / c.touchDriftPeriodSeconds
      const targetX = c.touchDriftDegrees * Math.sin(t)
      const targetY = c.touchDriftDegrees * Math.sin(t * 0.65)
      if (!ui.live()) neutral = undefined
      const { x, y } =
        ui.live() && reading && neutral
          ? tilt(reading.beta - neutral.beta, reading.gamma - neutral.gamma, reading.angle)
          : { x: offsetX, y: offsetY }
      const degrees = Math.hypot(x - targetX, y - targetY)
      const size = scale()
      ring.style.transform = 'translate(' + targetX * size + 'px,' + targetY * size + 'px)'
      ring.style.width = size * tolerance * 2 + 'px'
      dot.style.transform =
        'translate(' +
        clamp(x * size, -ui.pad.clientWidth * 0.44, ui.pad.clientWidth * 0.44) +
        'px,' +
        clamp(y * size, -ui.pad.clientHeight * 0.44, ui.pad.clientHeight * 0.44) +
        'px)'
      ui.pad.classList.toggle('mo-danger', degrees > tolerance)
      amount = liquid(amount, degrees, tolerance, rate, now - last)
      last = now
      draw(amount, x)
      letter(ui.time, clock((end - now) / 1000))
      letter(ui.value, amount.toFixed(1) + '%')
      const hint = ui.live() ? 'Tilt to follow the ring' : 'Drag to follow the ring'
      if (ui.help.textContent !== hint) ui.help.textContent = hint
      done = now >= end
      if (done || now - sent >= 75) {
        sent = now
        phone.send({ score: amount, angle: x, final: done }, done ? 'reliable' : 'fast')
      }
    })
    return {
      receive(m) {
        if (
          !record(m) ||
          m.type !== 'begin' ||
          !numeric(m.rate) ||
          !numeric(m.tolerance) ||
          !numeric(m.score)
        )
          return
        amount = m.score
        rate = m.rate
        tolerance = m.tolerance
        neutral = reading
        started = true
        done = m.final === true
        last = Math.min(end, phone.now())
        draw(amount)
        letter(ui.value, amount.toFixed(1) + '%')
      },
      paused(v) {
        paused = v
        drag = undefined
        if (!v && done) phone.send({ score: amount, final: true })
      },
      stop() {
        done = true
        cancel()
        ui.stop()
      },
    }
  },
}
