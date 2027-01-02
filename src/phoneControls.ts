type PointerHandlers = {
  enabled: () => boolean
  down: (event: PointerEvent) => void
  move?: (event: PointerEvent) => void
  release: (event: PointerEvent) => void
}

// Each stick or button owns one pointer. The game decides how to interpret its position.
// On interruption clear game-specific state and send a single neutral input.
export function phoneControls(root: HTMLElement, interrupt: () => void, key?: (e: KeyboardEvent) => void) {
  const doc = root.ownerDocument
  const win = doc.defaultView!
  const portrait = win.matchMedia('(orientation: portrait)')
  const events = new AbortController()
  const { signal } = events
  const owners = new Map<HTMLElement, number>()
  if (key) {
    win.addEventListener('keydown', key, { signal })
    win.addEventListener('keyup', key, { signal })
  }
  win.addEventListener('blur', interrupt, { signal })
  doc.addEventListener('visibilitychange', interrupt, { signal })
  portrait.addEventListener('change', interrupt, { signal })

  function bind(pad: HTMLElement, handlers: PointerHandlers) {
    function begin(e: PointerEvent) {
      if (e.button !== 0 || owners.has(pad) || !handlers.enabled()) return
      e.preventDefault()
      pad.setPointerCapture(e.pointerId)
      owners.set(pad, e.pointerId)
      handlers.down(e)
    }
    function move(e: PointerEvent) {
      if (owners.get(pad) === e.pointerId) handlers.move?.(e)
    }
    function end(e: PointerEvent) {
      if (owners.get(pad) !== e.pointerId) return
      owners.delete(pad)
      handlers.release(e)
    }
    pad.addEventListener('pointerdown', begin, { signal })
    if (handlers.move) pad.addEventListener('pointermove', move, { signal })
    pad.addEventListener('pointerup', end, { signal })
    pad.addEventListener('pointercancel', end, { signal })
    pad.addEventListener('lostpointercapture', end, { signal })
  }

  // Forget every thumb together. Never send a partial release during a pause or respawn.
  function reset() {
    for (const [pad, id] of owners) {
      owners.delete(pad)
      if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id)
    }
  }
  function stop() {
    events.abort()
    reset()
  }
  return { bind, held: (pad: HTMLElement) => owners.has(pad), reset, stop, portrait }
}
