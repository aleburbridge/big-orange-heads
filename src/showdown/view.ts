import { center, drawArena, scale } from './draw'
import type { ArenaView } from './arena'
import type { createIsland } from './island'

export async function prepareIsland() {
  if (typeof WebGL2RenderingContext === 'undefined') return
  try {
    const { loadModels, createIsland } = await import('./island')
    const models = await loadModels()
    return (self?: string) => createIsland(models, self)
  } catch (error) {
    console.warn('Could not load island', error)
  }
}

// Keep the same canvas for the joystick and Pachinko. The overhead field stays
// playable while textures load, and on browsers without a WebGL 2 context.
export function arenaDisplay(pen: CanvasRenderingContext2D, self?: string) {
  let island: ReturnType<typeof createIsland> | undefined
  let stopped = false
  let projected = false
  void prepareIsland()
    .then((create) => {
      if (!stopped) island = create?.(self)
    })
    .catch((error) => console.warn('Using overhead arena', error))
  return {
    draw(arena: ArenaView, time: number, genieSeat: number) {
      projected = !!island?.draw(pen, arena, time, genieSeat)
      if (!projected) drawArena(pen, arena, self)
    },
    target(x: number, y: number) {
      if (projected && island) return island.target(x, y)
      return { x: (1000 * x - center) / scale, y: (1000 * y - center) / scale }
    },
    stop() {
      stopped = true
      island?.dispose()
    },
  }
}
