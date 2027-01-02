import type { Phone } from '../../types'
import { element } from '../shared'
import { createCourse, type Course } from './course'
import { hz, introTicks, move, type Frame, type Swipe } from './match'
import { artReady, describe, draw, preload } from './draw'
import { cutaways, sound } from './media'

export function controller(phone: Phone) {
  const win = phone.root.ownerDocument.defaultView!
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
  const pad = element(phone.root, 'canvas', 'temple-pad')
  const ctx = pad.getContext('2d', { alpha: false })!
  pad.width = 480
  pad.height = 854
  pad.hidden = true
  pad.tabIndex = 0
  pad.setAttribute(
    'aria-description',
    'Swipe left or right to change lanes, up to jump, down to roll. Arrow keys also work.',
  )
  const result = element(phone.root, 'strong', 'temple-result')
  result.hidden = true
  result.setAttribute('role', 'status')
  preload()
  const film = cutaways(reduced)
  const audio = sound(win)
  let course: Course
  let last: Frame | undefined
  let pointer: { id: number; x: number; y: number } | undefined
  let seq = 0,
    raf = 0,
    paused = false,
    stopped = false,
    receivedAt = 0,
    lastPaint = -1
  function send(swipe: Swipe) {
    if (!last || last.winner || last.tick < introTicks || paused || stopped) return
    phone.send({ epoch: last.epoch, seq: ++seq, swipe })
  }
  function clear() {
    pointer = undefined
  }
  function drag(e: PointerEvent) {
    if (!pointer || e.pointerId !== pointer.id) return
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    clear()
    send(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down')
  }
  pad.onpointerdown = (e) => {
    if (paused || pointer || e.button !== 0 || last?.winner) return
    pad.setPointerCapture(e.pointerId)
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  pad.onpointermove = drag
  pad.onpointerup =
    pad.onpointercancel =
    pad.onlostpointercapture =
      (e) => {
        if (e.pointerId !== pointer?.id) return
        if (e.type === 'pointerup') drag(e)
        clear()
      }
  function key(e: KeyboardEvent) {
    if (
      e.defaultPrevented ||
      e.repeat ||
      pad.hidden ||
      phone.root.ownerDocument.querySelector('dialog[open]')
    )
      return
    const keys: Record<string, Swipe> = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
    }
    const swipe = keys[e.key]
    if (swipe) {
      e.preventDefault()
      send(swipe)
    }
  }
  win.addEventListener('keydown', key)
  win.addEventListener('blur', clear)

  function paint() {
    if (!last || stopped) return
    if (paused) {
      if (!last.tick) {
        if (artReady()) draw(ctx, course, last, reduced.matches, false)
        else raf = requestAnimationFrame(paint)
      }
      return
    }
    raf = requestAnimationFrame(paint)
    const ticks = Math.max(0, Math.floor(((phone.now() - receivedAt) * hz) / 1000))
    const elapsed = last.winner ? ticks : Math.min(6, ticks)
    if (elapsed === lastPaint || !artReady()) return
    lastPaint = elapsed
    // Interpolation always starts at the last host snapshot. Keep it intact
    // when multiple display frames share the same packet.
    const f = { ...last, ghosts: last.ghosts?.map((g) => ({ ...g })) ?? [] }
    if (f.winner) f.ending += elapsed
    else
      for (let i = 0; i < elapsed; i++) {
        if (++f.tick <= introTicks) continue
        move(f)
        for (const ghost of f.ghosts) move(ghost)
      }
    draw(ctx, course, f, reduced.matches, false, film.image(f))
  }
  return {
    receive(data: unknown) {
      const f = data as Frame
      if (
        stopped ||
        (last &&
          (last.epoch > f.epoch ||
            last.tick > f.tick ||
            // A fast snapshot from earlier in this tick can arrive after the reliable drop.
            (last.tick === f.tick && last.anvil && !f.anvil) ||
            (last.winner && (!f.winner || last.ending > f.ending))))
      )
        return
      if (!last || last.seed !== f.seed) course = createCourse(f.seed)
      if (f.epoch !== last?.epoch || f.winner) clear()
      audio?.update(course, f, last)
      const first = !last
      last = f
      receivedAt = phone.now()
      lastPaint = -1
      pad.hidden = false
      const label = describe(f)
      if (pad.ariaLabel !== label) pad.ariaLabel = label
      if (f.winner) {
        result.hidden = false
        result.textContent = f.first + ' becomes Genie!'
      }
      if (first) paint()
    },
    paused(value: boolean) {
      if (paused === value || stopped) return
      paused = value
      clear()
      cancelAnimationFrame(raf)
      audio?.pause(paused)
      if (paused) film.pause()
      lastPaint = -1
      paint()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      win.removeEventListener('keydown', key)
      win.removeEventListener('blur', clear)
      audio?.stop()
      film.stop()
      pad.remove()
      result.remove()
    },
  }
}
