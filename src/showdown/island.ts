import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { ocean, oceanBackground } from './water'
import { nameLabelSeconds } from './draw'
import { makeRider } from './rider'
import digits from './countdown.png'
import source from './bumper.glb?url'
import { flightSeconds, shrinkSeconds, type ArenaView } from './arena'

let clockImage: HTMLImageElement
let models: Promise<GLTF> | undefined
export function loadModels() {
  if (!models) {
    clockImage = new Image()
    clockImage.src = digits
    models = new GLTFLoader().loadAsync(source).catch((error) => {
      models = undefined
      throw error
    })
  }
  return models
}

// Positions on the playing surface are (x, 0, y). Use the actual render
// camera for picking so the shrinking platform never moves under a tap.
export function arenaCamera() {
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 24)
  const ray = new T.Raycaster()
  const ground = new T.Plane(new T.Vector3(0, 1, 0))
  function frame(aspect: number, radius: number) {
    const angle = aspect < 1.15 ? 0.79 : 0.55
    const distance = 4.6 * (0.64 + radius * 0.36)
    camera.position.set(0, distance * Math.sin(angle), distance * Math.cos(angle))
    camera.lookAt(0, 0, 0)
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(0.5 / (4.6 * Math.min(0.435 * aspect, 0.535))))
    camera.setViewOffset(aspect, 1, 0, 0.04, aspect, 1)
    camera.updateMatrixWorld()
  }
  function target(x: number, y: number) {
    ray.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), camera)
    const hit = ray.ray.intersectPlane(ground, new T.Vector3())
    return hit && { x: hit.x, y: hit.z }
  }
  function placeMetal(position: T.Vector3, ball: ArenaView['metal'][number]) {
    const { x, y, r, age } = ball
    const t = Math.min(1, age / flightSeconds)
    if (t === 1) return position.set(x, r, y)
    // Find the bottom of this view at launch height, then move toward the
    // camera by enough to hide the entire sphere below the frame.
    ray.setFromCamera(new T.Vector2(0, -1), camera)
    const direction = ray.ray.direction
    ray.ray.at((camera.position.y - 2 * r) / -direction.y, position)
    position.z += r / -direction.y
    position.lerp(new T.Vector3(x, r, y), t)
    position.y += 4 * t * (1 - t) * (0.65 + 0.12 * y) * (camera.position.length() / 4.6)
    return position
  }
  return { camera, frame, target, placeMetal }
}

export function createIsland(gltf: GLTF, self?: string) {
  const renderer = new T.WebGLRenderer({ antialias: false, alpha: false })
  const scene = new T.Scene()
  scene.background = new T.Color(oceanBackground)
  const { camera, frame, target, placeMetal } = arenaCamera()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const light = new T.DirectionalLight(0xfff5df, 2.75)
  light.position.set(-3, 7, 4)
  scene.add(light, new T.AmbientLight(0xffffff, 1.4))

  const island = gltf.scene.getObjectByName('Island')!.clone()
  island.position.y = -120 / 500
  scene.add(island)
  const sea = ocean(gltf.scene)
  scene.add(sea.group)
  const riders = new Map<number, ReturnType<typeof makeRider>>()
  const effects = new T.Group()
  scene.add(effects)
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x220f0c, transparent: true, opacity: 0.42, depthWrite: false }),
  )
  const warning = new T.Mesh(new T.RingGeometry(0.81, 1, 36), new T.MeshBasicMaterial({ color: 0xff3219 }))
  const ripple = new T.Mesh(new T.RingGeometry(0.96, 1, 48), new T.MeshBasicMaterial({ color: 0xffed9c }))
  const iron = new T.Mesh(
    new T.SphereGeometry(1, 16, 12),
    new T.MeshPhongMaterial({ color: 0x57617c, specular: 0x999aaa, shininess: 33 }),
  )
  function disc(template: T.Mesh, x: number, y: number, r: number) {
    const m = template.clone()
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.004, y)
    m.scale.setScalar(r)
    effects.add(m)
  }
  function draw(c: CanvasRenderingContext2D, a: ArenaView, time: number, genieSeat: number) {
    if (renderer.getContext().isContextLost()) return false
    const canvas = c.canvas
    const aspect = self ? 1 : T.MathUtils.clamp(canvas.clientWidth / (canvas.clientHeight || 1), 0.65, 2.4)
    const width = Math.round(canvas.height * aspect)
    if (canvas.width !== width) canvas.width = width
    const h = self ? 384 : 480
    const w = Math.round(h * aspect)
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false)
    frame(aspect, a.radius)
    island.scale.set(a.radius / 500, 1 / 500, a.radius / 500)
    sea.update(reduced.matches ? 0 : time)
    effects.clear()
    disc(ripple, 0, 0, a.radius)
    for (const [seat, rider] of riders) {
      if (!a.players.some((p) => p.seat === seat)) {
        if (reduced.matches) rider.group.visible = false
        else rider.fall(time, a.radius, sea.height)
      }
    }
    // Skip the Genie in seat order, even after a reconnect or elimination.
    for (const p of a.players) {
      let rider = riders.get(p.seat)
      if (!rider) {
        rider = makeRider(gltf, p.seat - 1 - Number(p.seat > genieSeat))
        riders.set(p.seat, rider)
        scene.add(rider.group)
      }
      rider.move(p.x, p.y, p.r, time)
      disc(shadow, p.x, p.y, p.r * 0.92)
    }
    for (const b of a.metal) {
      const flying = b.age < flightSeconds
      disc(flying ? warning : shadow, b.x, b.y, b.r)
      if (flying && reduced.matches) continue
      const wave = (b.age - flightSeconds) / 0.36
      if (wave > 0 && wave < 1) disc(ripple, b.x, b.y, wave * 0.68)
      const ball = iron.clone()
      placeMetal(ball.position, b)
      ball.scale.setScalar(b.r)
      effects.add(ball)
    }
    renderer.render(scene, camera)
    c.setTransform(canvas.height / 1000, 0, 0, canvas.height / 1000, 0, 0)
    c.drawImage(renderer.domElement, 0, 0, aspect * 1000, 1000)
    labels(c, camera, a, time, self)
    return true
  }
  return {
    draw,
    target,
    dispose() {
      // Drop the cached geometry and its WebGL listeners between matches.
      models = undefined
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

function labels(
  c: CanvasRenderingContext2D,
  camera: T.PerspectiveCamera,
  a: ArenaView,
  time: number,
  self?: string,
) {
  const w = camera.aspect * 1000
  if (clockImage.naturalWidth && !a.winner) {
    const seconds = Math.ceil(a.radius * shrinkSeconds)
    for (const [i, digit] of [Math.floor(seconds / 10), seconds % 10].entries()) {
      c.drawImage(clockImage, 0, digit * 16, 16, 16, w / 2 + (i - 1) * 66, 59, 66, 66)
    }
  }
  if (time >= nameLabelSeconds) return
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = '#221333'
  const size = self ? 44 : 32
  c.font = '900 ' + size + 'px "Orange Hand",sans-serif'
  c.lineWidth = size * 0.19
  const riders = a.players.map((p) => {
    const foot = new T.Vector3(p.x, 0, p.y).project(camera)
    const head = new T.Vector3(p.x, 2 * p.r + 0.24, p.y).project(camera)
    return { p, x: ((foot.x + 1) * w) / 2, top: (1 - head.y) * 500, bottom: (1 - foot.y) * 500 }
  })
  // Prefer a caption below the ball. Move it above if another rider is in the way.
  const occupied = [{ x: w / 2, top: 59, bottom: 125, half: 66 }, ...riders.map((r) => ({ ...r, half: 54 }))]
  for (const { p, x: anchor, top, bottom } of riders) {
    const text = p.seat + ' ' + (p.id === self ? 'YOU' : p.name)
    const half = Math.min(86, c.measureText(text).width / 2) + 6
    const x = T.MathUtils.clamp(anchor, half, w - half)
    const space = size / 2 + 7
    const clear = (y: number) =>
      y > space &&
      y < 1000 - space &&
      !occupied.some((o) => Math.abs(x - o.x) < half + o.half && y + space > o.top && y - space < o.bottom)
    const below = bottom + (self ? 62 : 48)
    const above = top - space - 6
    let y = below
    for (let i = 0; i < 8; i++) {
      const offset = i * (size + 9)
      if (clear(below + offset)) {
        y = below + offset
        break
      }
      if (clear(above - offset)) {
        y = above - offset
        break
      }
    }
    occupied.push({ x, top: y - size / 2, bottom: y + size / 2, half })
    c.fillStyle = p.id === self ? '#ffee39' : 'white'
    c.strokeText(text, x, y, 172)
    c.fillText(text, x, y, 172)
  }
  c.restore()
}
