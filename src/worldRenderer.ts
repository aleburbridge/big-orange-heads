import { WebGLRenderer } from 'three'

// Leave the 3D frame on the GPU. The transparent canvas above it owns labels and controls.
export function worldRenderer(hud: HTMLCanvasElement) {
  const canvas = hud.ownerDocument.createElement('canvas')
  // Requesting the context ourselves bypasses Three's single-sample default.
  const context = canvas.getContext('webgl2', { antialias: false })
  if (!context) return null
  const renderer = new WebGLRenderer({ canvas, context })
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
