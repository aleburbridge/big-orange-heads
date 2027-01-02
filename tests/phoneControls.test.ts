import { expect, it, vi } from 'vitest'
import { phoneControls } from '../src/phoneControls'

function setup() {
  const portrait = new EventTarget()
  const win = Object.assign(new EventTarget(), { matchMedia: () => portrait })
  const doc = Object.assign(new EventTarget(), { defaultView: win })
  const interrupt = vi.fn(() => controls.reset())
  const key = vi.fn()
  const controls = phoneControls({ ownerDocument: doc } as unknown as HTMLElement, interrupt, key)
  function stick() {
    const pad = Object.assign(new EventTarget(), {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      releasePointerCapture: vi.fn(),
    })
    const handlers = { enabled: () => true, down: vi.fn(), move: vi.fn(), release: vi.fn() }
    controls.bind(pad as unknown as HTMLElement, handlers)
    function fire(type: string, pointerId: number, button = 0) {
      pad.dispatchEvent(Object.assign(new Event(type), { pointerId, button }))
    }
    return { ...handlers, pad, fire }
  }
  return { stick, controls, win, doc, portrait, interrupt, key }
}

it('keeps each thumb on its own stick and releases once even when capture is lost', () => {
  const { stick, controls } = setup()
  const left = stick(),
    right = stick()
  left.fire('pointerdown', 0, 2)
  left.fire('pointerdown', 1)
  left.fire('pointerdown', 2)
  left.fire('pointermove', 2)
  left.fire('pointerup', 2)
  right.fire('pointerdown', 3)
  expect(left.pad.setPointerCapture).toHaveBeenCalledExactlyOnceWith(1)
  expect(left.move).not.toHaveBeenCalled()
  expect(left.release).not.toHaveBeenCalled()
  right.fire('lostpointercapture', 3)
  right.fire('pointerup', 3)
  expect(right.release).toHaveBeenCalledOnce()
  left.fire('pointermove', 1)
  expect(left.move).toHaveBeenCalledOnce()
  left.fire('pointercancel', 1)
  left.fire('lostpointercapture', 1)
  expect(left.release).toHaveBeenCalledOnce()
  controls.stop()
})

it('drops stale contacts silently on reset and removes all listeners on stop', () => {
  const { stick, controls, win, doc, portrait, interrupt, key } = setup()
  const move = stick()
  move.fire('pointerdown', 1)
  controls.reset()
  expect(move.pad.releasePointerCapture).toHaveBeenCalledWith(1)
  move.fire('pointerdown', 2)
  move.fire('lostpointercapture', 1)
  move.fire('pointermove', 2)
  expect(move.move).toHaveBeenCalledOnce()
  win.dispatchEvent(new Event('blur'))
  move.fire('pointerup', 2)
  expect(move.release).not.toHaveBeenCalled()
  doc.dispatchEvent(new Event('visibilitychange'))
  portrait.dispatchEvent(new Event('change'))
  win.dispatchEvent(new Event('keydown'))
  move.fire('pointerdown', 3)
  controls.stop()
  win.dispatchEvent(new Event('blur'))
  win.dispatchEvent(new Event('keyup'))
  move.fire('pointerdown', 4)
  expect(interrupt).toHaveBeenCalledTimes(3)
  expect(key).toHaveBeenCalledOnce()
  expect(move.pad.releasePointerCapture).toHaveBeenLastCalledWith(3)
  expect(move.down).toHaveBeenCalledTimes(3)
})
