// Render the supplied, unmodified costume and skeleton offline. Only this
// sheet ships to phones. See assets/temple/README.md for the source and cues.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const bytes = await readFile(process.argv[2])
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', hmr: false } })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  await server.listen()
  const page = await browser.newPage()
  await page.route('**/pikachu.glb', (route) =>
    route.fulfill({ body: bytes, contentType: 'model/gltf-binary' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'temple/cat.webp')
  const webp = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/pikachu.glb')
    const scene = new T.Scene()
    const key = new T.DirectionalLight(0xfff6ea, 2.15)
    key.position.set(-4, 7, 4)
    const rim = new T.DirectionalLight(0xffe7b5, 2.45)
    rim.position.set(2, 4, -5)
    scene.add(model, key, rim, new T.HemisphereLight(0xfffaf8, 0xffb085, 1.48))
    const mixer = new T.AnimationMixer(model)
    const gl = new T.WebGLRenderer({ antialias: true, alpha: true })
    const tile = 240
    gl.setSize(tile * 2, tile * 2)
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = 12 * tile
    const c = sheet.getContext('2d')
    c.imageSmoothingQuality = 'high'
    const cam = new T.OrthographicCamera(-400, 400, 700, -100, 1, 8000)
    cam.position.set(0, 750, 3200)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    let frame = 0
    function take(name, count, yaw) {
      const clip = animations.find((a) => a.name.startsWith(name + ' ['))
      const anim = mixer.clipAction(clip)
      anim.play()
      for (let j = 0; j < count; j++) {
        const t = j / count
        mixer.setTime(t * clip.duration)
        model.rotation.y = (yaw(t) * Math.PI) / 180
        model.updateMatrixWorld(true)
        // Keep feet at the same baseline through the roll and tumble.
        const bounds = new T.Box3()
        const point = new T.Vector3()
        model.traverse((part) => {
          if (!part.isMesh) return
          for (let i = 0; i < part.geometry.attributes.position.count; i++) {
            part.getVertexPosition(i, point)
            bounds.expandByPoint(point.applyMatrix4(part.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
          }
        })
        const center = bounds.getCenter(new T.Vector3())
        const span = bounds.getSize(new T.Vector3())
        const size = Math.max(800, span.y * 1.06, span.x * 1.06)
        const base =
          name === 'Jump F' ? Math.min(bounds.min.y + size * 0.1, center.y - size * 0.4) : bounds.min.y
        const bottom = Math.max(bounds.max.y - size * 0.97, base - size * 0.125)
        const x = Math.max(bounds.max.x - size * 0.47, Math.min(bounds.min.x + size * 0.47, 0))
        cam.left = x - size / 2
        cam.right = x + size / 2
        cam.bottom = bottom
        cam.top = bottom + size
        cam.updateProjectionMatrix()
        gl.render(scene, cam)
        const dx = (frame % 12) * tile,
          dy = Math.floor(frame / 12) * tile
        c.drawImage(gl.domElement, dx, dy, tile, tile)
        if (name === 'Damaged 2') {
          c.globalCompositeOperation = 'source-atop'
          c.globalAlpha = 0.58 * Math.min(1, (count - 1 - j) / 7)
          c.fillStyle = '#ff0c0c'
          c.fillRect(dx, dy, tile, tile)
          c.globalAlpha = 1
          c.globalCompositeOperation = 'source-over'
        }
        frame++
      }
      anim.stop()
    }
    take('Run', 8, () => 164)
    take('Run', 8, () => 222)
    take('Run', 8, () => 138)
    take('Jump F', 16, () => 157)
    take('Roll F', 13, (t) => 164 + 180 * t)
    take('Damaged 2', 14, () => 155)
    take('Fall', 4, () => 158)
    take('Landing Air X', 3, () => 164)
    take('Selected', 34, (t) => 164 * Math.min(1, Math.max(0, (t - 0.76) * 5)))
    take('Win 1', 36, (t) => 164 * Math.max(0, 1 - t * 5))
    return sheet.toDataURL('image/webp', 0.95).split(',')[1]
  })
  await writeFile('public/temple/pikachu.webp', Buffer.from(webp, 'base64'))
} finally {
  await browser.close()
  await server.close()
}
