import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import source from '../../assets/chess/chess_models.glb?url'

// Reuse one strip per model across both boards. CSS handles turns, pauses and
// reduced motion without keeping a WebGL context alive during the match.
let sheets: Promise<Map<string, string>> | undefined

export function chessModels() {
  return (sheets ??= renderSheets().catch(() => new Map<string, string>()))
}

async function renderSheets() {
  const images = new Map<string, string>()
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) return images
  const renderer = new T.WebGLRenderer({ canvas, context })
  const size = 80
  const frames = 48
  renderer.setSize(size * frames, size, false)
  renderer.autoClear = false
  renderer.setClearColor(0, 0)
  const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10)
  camera.position.set(0, 0.95, 4.9)
  camera.lookAt(0, 0, 0)
  const scene = new T.Scene()
  const light = new T.DirectionalLight(0xfff5df, 2.5)
  light.position.set(-4, 6, 4)
  const rim = new T.DirectionalLight(0xffffff, 2)
  rim.position.set(3, 4, -2)
  scene.add(light, rim, new T.HemisphereLight(0xffffff, 0xfff4e4, 1.5))
  try {
    const models = await new GLTFLoader().loadAsync(source)
    for (const model of [...models.scene.children]) {
      if (model.name === 'k') continue
      model.position.set(0, 0.01, 0)
      scene.add(model)
      const start = T.MathUtils.degToRad(model.name.toUpperCase() === 'N' ? -72 : 14)
      renderer.clear()
      for (let frame = 0; frame < frames; frame++) {
        renderer.setViewport(frame * size, 0, size, size)
        model.rotation.y = start + (frame * Math.PI * 2) / frames
        renderer.render(scene, camera)
      }
      scene.remove(model)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.94))
      if (blob) images.set(model.name, 'url("' + URL.createObjectURL(blob) + '")')
    }
    return images
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
