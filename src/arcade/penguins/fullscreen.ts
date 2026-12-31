// Ready supplies browser activation. A reconnected controller gets its first
// gesture on the sticks instead. Respect a subsequent browser exit.
export function fullscreen(panel: HTMLElement, signal: AbortSignal) {
  const doc = panel.ownerDocument
  const win = doc.defaultView!
  const frame = win.frameElement
  const orientation = win.screen.orientation as ScreenOrientation & {
    lock?: (direction: 'landscape') => Promise<void>
  }
  let requested = false
  let owned = false
  let locked = false
  function release() {
    frame?.classList.remove('penguin-expanded')
    if (locked) orientation.unlock()
    locked = false
    if (owned && doc.fullscreenElement === doc.documentElement) void doc.exitFullscreen().catch(() => {})
    owned = false
  }
  async function enter() {
    if (requested || signal.aborted || doc.fullscreenElement) return
    requested = true
    try {
      if (doc.fullscreenEnabled) await doc.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      // Denied requests still get the full available viewport.
    }
    owned = doc.fullscreenElement === doc.documentElement
    if (signal.aborted) return release()
    if (!owned) {
      frame?.classList.add('penguin-expanded')
      return
    }
    if (orientation?.lock) {
      try {
        await orientation.lock('landscape')
        locked = true
        if (!owned || signal.aborted) release()
      } catch {
        // Portrait-only browsers rotate the whole interface in CSS.
      }
    }
  }
  doc.addEventListener(
    'fullscreenchange',
    () => {
      if (owned && !doc.fullscreenElement) release()
    },
    { signal },
  )
  panel.addEventListener('pointerup', enter, { once: true, signal })
  signal.addEventListener('abort', release, { once: true })
  return enter
}
