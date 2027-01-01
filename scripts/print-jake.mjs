// Render the supplied, unmodified Jake model and skeleton offline. Only the
// rendered poses ship to phones. See assets/temple/README.md for the source and cues.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const bytes = await readFile(process.argv[2])
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', hmr: false } })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  await server.listen()
  const page = await browser.newPage()
  await page.route('**/jake.glb', (route) => route.fulfill({ body: bytes, contentType: 'model/gltf-binary' }))
  await page.goto(server.resolvedUrls.local[0] + 'temple/cat.webp')
  const { full, compact } = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/jake.glb')
    const scene = new T.Scene()
    const key = new T.DirectionalLight(0xfff6ea, 1.75)
    key.position.set(-4, 7, 4)
    const rim = new T.DirectionalLight(0xffe7b5, 1.55)
    rim.position.set(2, 4, -5)
    scene.add(model, key, rim, new T.HemisphereLight(0xffffff, 0xffd4b8, 1.85))
    const mixer = new T.AnimationMixer(model)
    const gl = new T.WebGLRenderer({ antialias: true, alpha: true })
    const tile = 240
    gl.setSize(tile * 2, tile * 2)
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = 12 * tile
    const c = sheet.getContext('2d')
    c.imageSmoothingQuality = 'high'
    const cam = new T.OrthographicCamera(-6, 6, 10.5, -1.5, 0.1, 100)
    cam.position.set(0, 6, 40)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    let frame = 0
    const salmon = new Image()
    salmon.src = '/assets/temple/26.2/textures/item/salmon.png'
    await salmon.decode()
    const fingers = ['L_Index_jnt', 'R_Index_jnt'].map((name) => model.getObjectByName(name))
    const hips = model.getObjectByName('Root_jnt')
    const smooth = (t) => {
      const u = Math.max(0, Math.min(1, t))
      return u * u * (3 - 2 * u)
    }
    function take(name, count, yaw = () => 180, sample = (t) => t) {
      const clip = animations.find((a) => a.name === name)
      if (!clip) throw Error('Missing Jake animation ' + name)
      const anim = mixer.clipAction(clip)
      anim.play()
      for (let j = 0; j < count; j++) {
        const t = j / count
        mixer.setTime(sample(t, j) * clip.duration)
        model.rotation.y = (yaw(t) * Math.PI) / 180
        model.updateMatrixWorld(true)
        // The race supplies world motion. Remove the lateral translation
        // from each dodge and keep the same scale through compact poses.
        const bounds = new T.Box3()
        const point = new T.Vector3()
        model.traverse((part) => {
          if (!part.isMesh) return
          for (let i = 0; i < part.geometry.attributes.position.count; i++) {
            part.getVertexPosition(i, point)
            bounds.expandByPoint(point.applyMatrix4(part.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
          }
        })
        const hip = hips.getWorldPosition(new T.Vector3()).applyMatrix4(cam.matrixWorldInverse)
        const x = name.startsWith('dodge') ? hip.x : 0
        const base = name === 'run' ? Math.min(0, bounds.min.y) : bounds.min.y
        const bottom = Math.max(bounds.max.y - 11.8, base - 1.5)
        cam.left = x - 6
        cam.right = x + 6
        cam.bottom = bottom
        cam.top = bottom + 12
        cam.updateProjectionMatrix()
        gl.render(scene, cam)
        const dx = (frame % 12) * tile,
          dy = Math.floor(frame / 12) * tile
        c.drawImage(gl.domElement, dx, dy, tile, tile)
        // On the fourth finish frame the fish leaves its pedestal. Project
        // Jake's grip so the supplied salmon follows his hands to his mouth.
        if (name.endsWith('_eating_sandwich') && j >= 3 && j < 26) {
          const [left, right] = fingers.map((finger) => finger.getWorldPosition(new T.Vector3()))
          const grip = left.lerp(right, 0.5).project(cam)
          const side = tile * 0.28 * (1 - smooth((j - 16) / 10))
          c.save()
          c.imageSmoothingEnabled = false
          c.translate(dx + ((1 + grip.x) * tile) / 2, dy + ((1 - grip.y) * tile) / 2 - 5)
          c.rotate(Math.PI / 4)
          c.drawImage(salmon, -side / 2, -side / 2, side, side)
          c.restore()
        }
        if (name === 'stumble_low') {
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
    take('run', 8)
    // Nine simulation ticks per lane give the dodge three frames at 20 fps.
    const dodge = (_, j) => [0, 0.2, 0.78][j]
    take('dodgeLeft', 3, () => 199, dodge)
    take('dodgeRight', 3, () => 161, dodge)
    take('jump_salto', 16)
    take('roll', 13)
    take('stumble_low', 14)
    take('hangtime', 10)
    take('landing', 3)
    // Face the player to beckon, then turn up the track. At the finish
    // turn back and time the catch and bite to the existing salmon cue.
    take(
      'animation_library_jake_come_on',
      36,
      (t) => 180 * smooth((t - 0.7) / 0.28),
      (t) => 0.2 + 0.8 * t,
    )
    take(
      'animation_library_jake_eating_sandwich',
      38,
      (t) => 180 - 158 * smooth(t / 0.26),
      (t) => 0.435 + 0.285 * t,
    )
    if (frame !== 144) throw Error('Jake sheet does not match the expected 12 × 12 layout')
    // Inline a small copy so all poses work during a slow or failed download.
    const small = document.createElement('canvas')
    small.width = small.height = 12 * 72
    const ctx = small.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(sheet, 0, 0, small.width, small.height)
    return {
      full: sheet.toDataURL('image/webp', 0.95).split(',')[1],
      compact: small.toDataURL('image/webp', 0.8).split(',')[1],
    }
  })
  await writeFile('public/temple/jake.webp', Buffer.from(full, 'base64'))
  await writeFile('assets/temple/jake-small.webp', Buffer.from(compact, 'base64'))
} finally {
  await browser.close()
  await server.close()
}
