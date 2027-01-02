import * as T from 'three'
import { countdownSeconds } from '../messages'
import { spawnHeight } from './intro'
import { worldRenderer } from '../worldRenderer'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { ocean, oceanBackground } from './water'
import { makeRider } from './rider'
import digits from './countdown.png'
import source from './bumper.glb?url'
import { flightSeconds, shrinkSeconds, type ArenaView } from './arena'

const nameLabelSeconds = 10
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

export function createIsland(gltf: GLTF, hud: HTMLCanvasElement, self?: string) {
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
  const effects: T.Mesh[] = []
  let used = 0
  function effect(template: T.Mesh) {
    let mesh = effects[used]
    if (!mesh) {
      mesh = template.clone()
      effects.push(mesh)
      scene.add(mesh)
    }
    used++
    mesh.geometry = template.geometry
    mesh.material = template.material
    mesh.visible = true
    return mesh
  }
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
    const m = effect(template)
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.004, y)
    m.scale.setScalar(r)
  }
  const surface = worldRenderer(hud)
  if (!surface) return
  const { renderer, dispose: releaseWorld } = surface
  let lastTime: number | undefined
  function draw(c: CanvasRenderingContext2D, a: ArenaView, time: number, genieSeat: number) {
    if (renderer.getContext().isContextLost()) throw Error('Lost WebGL')
    const canvas = c.canvas
    const aspect = self ? 1 : T.MathUtils.clamp(canvas.clientWidth / (canvas.clientHeight || 1), 0.65, 2.4)
    const height = Math.min(
      self ? 900 : 1100,
      Math.max(384, Math.ceil(canvas.clientHeight * devicePixelRatio)),
    )
    const width = Math.round(height * aspect)
    if (time === lastTime && canvas.height === height && canvas.width === width) return
    if (canvas.height !== height) canvas.height = height
    if (canvas.width !== width) canvas.width = width
    const h = Math.min(self ? 384 : 480, height)
    const w = Math.round(h * aspect)
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false)
    frame(aspect, a.radius)
    island.scale.set(a.radius / 500, 1 / 500, a.radius / 500)
    sea.update(reduced.matches ? 0 : Math.max(0, time))
    used = 0
    let falling = false
    // Skip the Genie in seat order, even after a reconnect or elimination.
    function riderFor(seat: number) {
      let rider = riders.get(seat)
      if (!rider) {
        rider = makeRider(gltf, seat - 1 - Number(genieSeat > 0 && seat > genieSeat))
        riders.set(seat, rider)
        scene.add(rider.group)
      }
      return rider
    }
    for (const rider of riders.values()) rider.group.visible = false
    if (!reduced.matches) {
      for (const path of a.falls) {
        const rider = riderFor(path.seat)
        rider.group.visible = true
        rider.fall(time, path, sea.height)
        falling ||= rider.group.visible
      }
    }
    const spawning = time < -countdownSeconds
    const landed = spawning ? [] : a.players
    for (const [index, p] of a.players.entries()) {
      const lift = spawning ? spawnHeight(time, index, a.players.length, reduced.matches) : 0
      if (lift === undefined) continue
      const rider = riderFor(p.seat)
      rider.move(p.x, p.y, p.r, Math.max(0, time))
      rider.group.position.y = lift
      disc(shadow, p.x, p.y, (p.r * 0.92) / (1 + lift))
      if (spawning && lift <= 0.1) landed.push(p)
    }
    for (const b of a.metal) {
      const flying = b.age < flightSeconds
      disc(flying ? warning : shadow, b.x, b.y, b.r)
      if (flying && reduced.matches) continue
      const wave = (b.age - flightSeconds) / 0.36
      if (wave > 0 && wave < 1) disc(ripple, b.x, b.y, wave * 0.68)
      const ball = effect(iron)
      ball.rotation.x = 0
      placeMetal(ball.position, b)
      ball.scale.setScalar(b.r)
    }
    for (let i = used; i < effects.length; i++) effects[i].visible = false
    renderer.render(scene, camera)
    c.resetTransform()
    c.clearRect(0, 0, width, height)
    c.scale(height / 1000, height / 1000)
    labels(c, camera, a, landed, time, self)
    if (clockImage.complete) lastTime = time
    return falling
  }
  return {
    draw,
    target,
    dispose() {
      // Drop the cached geometry and its WebGL listeners between matches.
      models = undefined
      releaseWorld()
    },
  }
}

function labels(
  c: CanvasRenderingContext2D,
  camera: T.PerspectiveCamera,
  a: ArenaView,
  landed: ArenaView['players'],
  time: number,
  self?: string,
) {
  const w = camera.aspect * 1000
  if (clockImage.naturalWidth && !a.winner && time >= -countdownSeconds) {
    if (time < 0) {
      c.save()
      c.imageSmoothingEnabled = false
      c.drawImage(clockImage, 0, -time * 16, 16, 16, w / 2 - 60, 12, 120, 120)
      c.restore()
    } else {
      const seconds = Math.ceil(a.radius * shrinkSeconds)
      for (const [i, digit] of [Math.floor(seconds / 10), seconds % 10].entries()) {
        c.drawImage(clockImage, 0, digit * 16, 16, 16, w / 2 + (i - 1) * 66, 59, 66, 66)
      }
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
  const riders = landed.map((p) => {
    const foot = new T.Vector3(p.x, 0, p.y).project(camera)
    const head = new T.Vector3(p.x, 2 * p.r + 0.24, p.y).project(camera)
    return { p, x: ((foot.x + 1) * w) / 2, top: (1 - head.y) * 500, bottom: (1 - foot.y) * 500 }
  })
  // Prefer a caption below the ball. Move it above if another rider is in the way.
  const clock = time < 0 ? { top: 0, bottom: 140 } : { top: 59, bottom: 125 }
  const occupied = [{ x: w / 2, ...clock, half: 66 }, ...riders.map((r) => ({ ...r, half: 54 }))]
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
