// Print the Ready and fallback cutout from the live victory pose.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/studio', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto(server.resolvedUrls.local[0] + 'studio')
  const image = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const { animateKorora } = await import('/src/arcade/penguins/korora.ts')
    const loader = new GLTFLoader()
    const { scene } = await loader.loadAsync('/assets/models/penguins/korora.glb')
    const jewel = await loader.loadAsync('/assets/models/penguins/jewel.glb')
    scene.getObjectByName('Head').add(jewel.scene)
    animateKorora(scene)('danse', 33 / 60, false)
    const sun = new T.DirectionalLight(0xfff3da, 2)
    sun.position.set(-4, 8, -5)
    scene.add(sun, new T.AmbientLight(0xeafaff, 2.22))
    const camera = new T.OrthographicCamera(-1.08, 1.08, 1.08, -1.08, 0.1, 20)
    camera.position.set(2.3, 1.65, -5)
    camera.lookAt(0, 0.95, 0)
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(480, 480)
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/webp', 0.95)
  })
  await writeFile('assets/sprites/penguins/korora.webp', Buffer.from(image.split(',')[1], 'base64'))
} finally {
  await browser.close()
  await server.close()
}
