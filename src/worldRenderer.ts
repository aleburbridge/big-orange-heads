import { WebGLRenderer } from 'three'

// Leave the 3D frame on the GPU. The transparent 2D canvas above it owns
// labels, controls and the fallback picture if WebGL is unavailable.
export function worldRenderer(hud: HTMLCanvasElement) {
  const canvas = hud.ownerDocument.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas })
  canvas.className = 'game-world'
  canvas.setAttribute('aria-hidden', 'true')
  hud.before(canvas)
  return {
    renderer,
    dispose() {
      canvas.remove()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
