import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import digits from './countdown.png'
import source from './bumper.glb?url'
import { fallSeconds, shrinkSeconds, type ArenaView } from './arena'

const cast = ['Mario', 'Luigi', 'Peach', 'Yoshi', 'Wario', 'DK', 'Toad']
const skins = ['Ball', 'Ball1', 'Ball2', 'Ball3', 'Ball4', 'Ball5', 'Ball']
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
  return { camera, frame, target }
}

function lit(model: T.Object3D) {
  model.traverse((part) => {
    if (part instanceof T.Mesh) {
      part.material = new T.MeshLambertMaterial({
        map: part.material.map,
        alphaTest: 0.45,
        side: T.DoubleSide,
      })
    }
  })
  return model
}

function makeRider(gltf: GLTF, index: number) {
  const name = cast[index]
  const rider = lit(gltf.scene.getObjectByName(name)!.clone())
  const bounds = new T.Box3().setFromObject(rider)
  const size = (name === 'Toad' ? 0.19 : 0.235) / (bounds.max.y - bounds.min.y)
  rider.scale.setScalar(size)
  rider.position.y = -bounds.min.y * size - 0.009
  const mixer = new T.AnimationMixer(rider)
  const walk = mixer.clipAction(T.AnimationClip.findByName(gltf.animations, name)!)
  walk.play()
  const body = new T.Group()
  body.add(rider)
  const ball = lit(gltf.scene.getObjectByName(skins[index])!.clone())
  ball.rotation.set(-0.35, index * 0.57, 0.31)
  const group = new T.Group()
  group.add(body, ball)
  let previous: { x: number; y: number } | undefined
  let lastSeen = 0
  function fall(time: number, radius: number) {
    const t = time - lastSeen
    group.visible = !!previous && t < 0.59
    if (!group.visible || !previous) return
    const angle = Math.atan2(previous.x, previous.y)
    const distance = Math.max(radius, Math.hypot(previous.x, previous.y)) + 0.77 * t
    group.position.set(Math.sin(angle) * distance, -2.9 * t * t, Math.cos(angle) * distance)
    body.rotation.x = t * 2.5
  }
  function move(x: number, y: number, r: number, time: number) {
    group.visible = true
    if (previous && time === lastSeen) return
    const dt = time - lastSeen
    lastSeen = time
    group.position.set(x, 0, y)
    ball.position.y = r
    ball.scale.setScalar(r / 65.5)
    body.position.y = 2 * r
    const dx = x - (previous?.x ?? x),
      dy = y - (previous?.y ?? y)
    const distance = Math.hypot(dx, dy)
    if (!previous) body.rotation.y = Math.atan2(-x, -y)
    if (distance > 0) {
      ball.rotateOnWorldAxis(new T.Vector3(dy, 0, -dx).normalize(), distance / r)
      const turn = Math.atan2(dx, dy) - body.rotation.y
      body.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14)
    }
    walk.weight = Math.min(1, distance / Math.max(0.0001, dt * 0.44))
    mixer.update(distance * 1.75)
    previous = { x, y }
  }
  return { group, move, fall }
}

export function createIsland(gltf: GLTF, self?: string) {
  const renderer = new T.WebGLRenderer({ antialias: false, alpha: false })
  const scene = new T.Scene()
  const { camera, frame, target } = arenaCamera()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const light = new T.DirectionalLight(0xfff5df, 2.75)
  light.position.set(-3, 7, 4)
  scene.add(light, new T.AmbientLight(0xffffff, 1.4))

  const island = gltf.scene.getObjectByName('Island')!.clone()
  island.position.y = -120 / 500
  scene.add(island)
  function water(name: string, height: number, tiles: number) {
    const mesh = gltf.scene.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
    const material = mesh.material.clone()
    if (name === 'Foam') material.opacity = 0.045
    else material.color.setRGB(0.52, 0.48, 0.68)
    const map = mesh.material.map!.clone()
    material.map = map
    map.repeat.set(tiles, tiles)
    const layer = new T.Mesh(new T.PlaneGeometry(18, 18), material)
    layer.rotation.x = -Math.PI / 2
    layer.position.y = height
    scene.add(layer)
    return map
  }
  const sea = water('Sea', -0.24, 25)
  const foam = water('Foam', -0.239, 23)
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
  const squid = lit(gltf.scene.getObjectByName('Blooper')!.clone())
  squid.scale.setScalar(0.0011)
  scene.add(squid)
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
    sea.offset.x = reduced.matches ? 0 : time * 0.037
    foam.offset.y = reduced.matches ? 0 : time * 0.069
    effects.clear()
    // A Blooper surfaces beyond the ledge, outside the collision field.
    const phase = time * 0.41
    squid.visible = !reduced.matches && Math.sin(phase) > 0
    squid.position.set(1.32 * Math.cos(phase), -0.26 + 0.064 * Math.sin(time * 5), 1.32 * Math.sin(phase))
    squid.rotation.z = 0.13 * Math.sin(time * 4)
    for (const [seat, rider] of riders) {
      if (!a.players.some((p) => p.seat === seat)) {
        if (reduced.matches) rider.group.visible = false
        else rider.fall(time, a.radius)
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
      const t = Math.min(1, b.age / fallSeconds)
      disc(t < 1 ? warning : shadow, b.x, b.y, b.r)
      const wave = (b.age - fallSeconds) / 0.36
      if (wave > 0 && wave < 1) disc(ripple, b.x, b.y, wave * 0.68)
      const ball = iron.clone()
      ball.position.set(b.x, b.r + (1 - t * t) * 0.85, b.y)
      ball.scale.setScalar(b.r)
      effects.add(ball)
    }
    renderer.render(scene, camera)
    c.setTransform(canvas.height / 1000, 0, 0, canvas.height / 1000, 0, 0)
    c.drawImage(renderer.domElement, 0, 0, aspect * 1000, 1000)
    labels(c, camera, a, self)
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

function labels(c: CanvasRenderingContext2D, camera: T.PerspectiveCamera, a: ArenaView, self?: string) {
  const w = camera.aspect * 1000
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = '#221333'
  if (clockImage.naturalWidth && !a.winner) {
    const seconds = Math.ceil(a.radius * shrinkSeconds)
    for (const [i, digit] of [Math.floor(seconds / 10), seconds % 10].entries()) {
      c.drawImage(clockImage, 0, digit * 16, 16, 16, w / 2 + (i - 1) * 66, 59, 66, 66)
    }
  }
  const size = self ? 44 : 32
  c.font = '900 ' + size + 'px "DM Sans Variable",sans-serif'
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
