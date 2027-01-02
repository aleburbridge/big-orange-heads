import type { ArenaView } from './arena'
import type { createIsland } from './island'

async function load(signal: AbortSignal) {
  if (typeof WebGL2RenderingContext === 'undefined') return
  try {
    const { loadModels, createIsland } = await import('./island')
    if (signal.aborted) return
    const models = await loadModels(signal)
    return (canvas: HTMLCanvasElement, self?: string) => createIsland(models, canvas, self)
  } catch (error) {
    if (!signal.aborted) console.warn('Could not load island', error)
  }
}

// Ready warms one display. Each active display takes exclusive ownership so
// stopping a preview cannot close a live island's bitmaps.
let prepared: ReturnType<typeof startLoading> | undefined
function startLoading() {
  const controller = new AbortController()
  return { controller, ready: load(controller.signal) }
}

export function prepareShowdown() {
  const next = (prepared ??= startLoading())
  function cancel() {
    if (prepared !== next) return
    prepared = undefined
    next.controller.abort()
  }
  void next.ready.then((create) => {
    if (!create) cancel()
  })
  return cancel
}

export function arenaDisplay(pen: CanvasRenderingContext2D, self?: string) {
  let island: ReturnType<typeof createIsland> | undefined
  const { controller, ready } = prepared ?? startLoading()
  prepared = undefined
  let rescue = 0
  let pending: [ArenaView, number, number] | undefined

  function message(text: string) {
    const { width, height } = pen.canvas
    pen.resetTransform()
    pen.clearRect(0, 0, width, height)
    pen.textAlign = 'center'
    pen.fillStyle = '#fff3d9'
    pen.font = '900 ' + height / 20 + 'px "Orange Hand", sans-serif'
    pen.fillText(text, width / 2, height / 2, width * 0.9)
  }
  function stop() {
    controller.abort()
    if (rescue) cancelAnimationFrame(rescue)
    pending = undefined
    const current = island
    island = undefined
    try {
      current?.dispose()
    } catch (error) {
      console.warn('Could not release island', error)
    }
  }
  function failed(error?: unknown) {
    if (error) console.warn('Could not display island', error)
    const text = '3D arena unavailable'
    pen.canvas.ariaDescription = text
    message(text)
    stop()
  }
  function draw(arena: ArenaView, time: number, genieSeat: number) {
    if (controller.signal.aborted) return
    if (!island) {
      // A phone may receive just one frame for the whole countdown.
      pending = [arena, time, genieSeat]
      return
    }
    try {
      const start = arena.winner ? performance.now() : 0
      const falling = island.draw(pen, arena, time, genieSeat)
      // The match clock stops at the result. Keep only the rescue playing beneath the banner.
      if (arena.winner && falling && !rescue) {
        rescue = requestAnimationFrame(() => {
          rescue = 0
          draw(arena, time + (performance.now() - start) / 1000, genieSeat)
        })
      }
    } catch (error) {
      // A display failure must not interrupt simulation or the next handoff.
      failed(error)
    }
  }
  message('Loading island…')
  void ready
    .then((create) => {
      if (controller.signal.aborted) return
      island = create?.(pen.canvas, self)
      if (!island) return failed()
      if (pending) draw(...pending)
      pending = undefined
    })
    .catch(failed)
  return { draw, target: (x: number, y: number) => island?.target(x, y), stop }
}
