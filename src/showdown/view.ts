import { center, drawArena, scale } from './draw'
import type { ArenaView } from './arena'
import type { createIsland } from './island'

export function prepareShowdown() {
  void prepareIsland()
}

async function prepareIsland() {
  if (typeof WebGL2RenderingContext === 'undefined') return
  try {
    const { loadModels, createIsland } = await import('./island')
    const models = await loadModels()
    return (canvas: HTMLCanvasElement, self?: string) => createIsland(models, canvas, self)
  } catch (error) {
    console.warn('Could not load island', error)
  }
}

// Keep the same canvas for steering and aiming. The overhead field stays
// playable while textures load, and on browsers without a WebGL 2 context.
export function arenaDisplay(pen: CanvasRenderingContext2D, self?: string) {
  let island: ReturnType<typeof createIsland> | undefined
  let stopped = false
  let projected = false
  void prepareIsland()
    .then((create) => {
      if (!stopped) island = create?.(pen.canvas, self)
    })
    .catch((error) => console.warn('Using overhead arena', error))
  function release() {
    const current = island
    island = undefined
    try {
      current?.dispose()
    } catch (error) {
      console.warn('Could not release arena renderer', error)
    }
  }
  return {
    draw(arena: ArenaView, time: number, genieSeat: number) {
      projected = false
      try {
        projected = !!island?.draw(pen, arena, time, genieSeat)
      } catch (error) {
        // Simulation, packet delivery and handoff must survive a failed frame.
        release()
        console.warn('Using overhead arena', error)
      }
      if (!projected) {
        if (pen.canvas.width !== pen.canvas.height) pen.canvas.width = pen.canvas.height
        drawArena(pen, arena, time, self)
      }
    },
    target(x: number, y: number) {
      if (projected && island) return island.target(x, y)
      return { x: (1000 * x - center) / scale, y: (1000 * y - center) / scale }
    },
    stop() {
      stopped = true
      release()
    },
  }
}
