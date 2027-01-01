import * as T from 'three'
import { worldRenderer } from '../../worldRenderer'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { animateKorora } from './korora'
import { asset } from './audio'
import { hz, type Frame } from './match'
import bonusesUrl from '../../../assets/penguins/powerups/bonuses.glb?url'
import { pickups, fromMission, genieScale, playerScale, mapScale, reach, projectileRadius } from './ice'
import { terrain } from './terrain'
import type { Camera } from './view'

// A rotating display can keep the downloaded files until it unmounts. Each
// scene still owns its decoded bitmaps, actors and WebGL context.
const sources = new WeakMap<HTMLElement, Map<string, Blob>>()

export async function scene(signal: AbortSignal, canvas: HTMLCanvasElement, reuseFor?: HTMLElement) {
  // A missing context cannot be fixed by retrying the model downloads.
  const surface = worldRenderer(canvas)
  if (!surface) return null
  const { renderer, dispose } = surface
  const world = new T.Scene()
  signal.addEventListener('abort', () => {
    world.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        for (const m of [o.material].flat()) m.dispose()
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
      }
    })
    dispose()
  })
  const files = reuseFor && (sources.get(reuseFor) ?? new Map<string, Blob>())
  async function fetchAsset(name: string) {
    const cached = files?.get(name)
    if (cached) return new Response(cached)
    const response = await fetch(name, { signal, cache: 'no-cache' })
    if (!response.ok) throw Error(name + ' HTTP ' + response.status)
    if (!files) return response
    const file = await response.blob()
    files.set(name, file)
    return new Response(file)
  }
  const texture = async (name: string) => {
    const response = await fetchAsset(asset(name))
    const bitmap = await createImageBitmap(await response.blob())
    if (signal.aborted) {
      bitmap.close()
      throw Error('Stopped')
    }
    const map = new T.Texture(bitmap)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.needsUpdate = true
    signal.addEventListener('abort', () => {
      map.dispose()
      bitmap.close()
    })
    return map
  }
  const modelFrom = async (name: string) => {
    const response = await fetchAsset(name)
    const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')
    gltf.scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const map = o.material.map as T.Texture | undefined
      if (!map) return
      const release = () => {
        map.dispose()
        map.image?.close?.()
      }
      if (signal.aborted) release()
      else signal.addEventListener('abort', release, { once: true })
    })
    return gltf
  }
  const [model, korora, ice, drifts, rock, wall, water, snow, jewel, bonuses, skins] = await Promise.all([
    modelFrom(asset('penguin.glb')),
    modelFrom(asset('korora.glb')),
    texture('snow1.jpg'),
    texture('snow4.jpg'),
    texture('rock1.jpg'),
    texture('glace02.jpg'),
    texture('blue_water.png'),
    texture('neige.jpg'),
    modelFrom(asset('jewel.glb')),
    modelFrom(bonusesUrl),
    Promise.all(
      ['player2', 'player3', 'player4'].map((name) =>
        Promise.all([texture(name + '.png'), texture(name + '-hit.png')]),
      ),
    ),
  ])
  signal.throwIfAborted()
  const overhead = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 210)
  const eyes = new T.PerspectiveCamera(65, 1, 0.06, 210)
  world.background = new T.Color(0x94dafa)
  const haze = new T.Fog(0xc7ecff, 46, 133)
  const sun = new T.DirectionalLight(0xfff3da, 2)
  sun.position.set(-4, 8, 5)
  world.add(sun, new T.AmbientLight(0xeafaff, 2.22))
  world.add(terrain(ice, drifts, rock, wall))
  const sea = new T.Mesh(
    new T.PlaneGeometry(320, 320),
    new T.MeshBasicMaterial({ map: water, color: 0x89bfe9 }),
  )
  water.repeat.set(18, 18)
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -2.1
  world.add(sea)
  const mesh = (name: string) => (model.scene.getObjectByName(name) as T.Mesh).geometry
  const cliff = new T.MeshLambertMaterial({ map: wall, side: T.DoubleSide })
  // Move the original cliffs back from the playable rim so they never
  // conceal a target or a fall. Keep the spectator camera clear of them.
  function glacier(name: string, x: number, y: number, stretch: number, height: number, angle = 0) {
    const peak = new T.Mesh(mesh(name), cliff)
    const p = fromMission(x, y)
    peak.position.set(p.x, -3, p.y)
    peak.scale.set(mapScale * stretch, mapScale, height)
    peak.rotation.set(-Math.PI / 2, 0, angle)
    peak.layers.set(1)
    world.add(peak)
  }
  glacier('glaciera', 304.807, 212, 0.95099, 0.42)
  glacier('glacierb', 232, 115.884, 1, 0.46)
  glacier('glacierc', 220, 92, 1, 0.41)
  glacier('glacierd', 365, 99.812, 1, 0.55)
  glacier('glaciera', 243.298, -126.944, 2.14087, 0.64, 3.69)
  eyes.layers.enable(1)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.78, 24),
    new T.MeshBasicMaterial({ color: 0x114577, opacity: 0.28, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  const ball = new T.Mesh(mesh('projectile'), new T.MeshLambertMaterial({ map: snow, side: T.DoubleSide }))
  const item = (name: string) => bonuses.scene.getObjectByName(name) as T.Mesh
  const drops = pickups.map(({ weapon, x, y }) => {
    const body = item(weapon).clone()
    body.scale.setScalar(weapon === 'dynamite' ? 1.55 : 1.85)
    const shade = shadow.clone()
    shade.position.set(x, 0.02, y)
    body.position.set(x, 1, y)
    world.add(body, shade)
    return { body, shade, weapon }
  })
  const projectiles = { snow: ball, bomb: item('bomb'), dynamite: item('dynamite'), burst: item('clownfish') }
  const shots: T.Mesh[] = []
  korora.scene.getObjectByName('Head')!.add(jewel.scene)
  korora.scene.scale.setScalar(1.23)
  const genie = { body: korora.scene, animate: animateKorora(korora.scene) }

  function human(skin: number) {
    const body = clone(model.scene.getObjectByName('Penguin')!)
    const maps = skins[skin - 1]
    const material = new T.MeshLambertMaterial({ map: maps[0], side: T.DoubleSide })
    body.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.material = material
        o.frustumCulled = false
      }
    })
    body.rotation.x = -Math.PI / 2
    body.scale.setScalar(playerScale)
    const mixer = new T.AnimationMixer(body)
    const actions = new Map(model.animations.map((a) => [a.name, mixer.clipAction(a)]))
    let previous = ''
    const animate: typeof genie.animate = (pose, seconds, reduced) => {
      material.map = maps[Number(pose === 'hit')]
      if (previous !== pose) {
        mixer.stopAllAction()
        actions.get(pose)!.play()
        previous = pose
      }
      mixer.setTime(reduced ? 0 : seconds)
    }
    return { body, animate }
  }
  function actor(p: Frame['players'][number]) {
    const { body, animate } = p.genie ? genie : human(p.skin)
    const group = new T.Group()
    group.add(body)
    const shade = shadow.clone()
    if (p.genie) {
      group.scale.setScalar(genieScale)
      shade.scale.setScalar(genieScale)
    }
    world.add(group, shade)
    return { group, shade, animate }
  }
  const actors: ReturnType<typeof actor>[] = []
  if (reuseFor && files) sources.set(reuseFor, files)
  return (f: Frame, cam: Camera, reduced: boolean) => {
    if (renderer.getContext().isContextLost()) throw Error('Lost WebGL')
    const { width: w, height: h } = canvas
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false)
    const { me, yaw, scale, tilt, champion } = cam
    world.fog = me || champion ? haze : null
    if (champion) {
      const angle = champion.yaw - 0.35
      // Pull back with the rig so the victory dance stays in frame.
      const dz = 5.5 * genieScale
      eyes.position.set(
        champion.x + dz * Math.sin(angle),
        1.65 * genieScale,
        champion.y - dz * Math.cos(angle),
      )
      eyes.lookAt(champion.x, 1.4 * genieScale, champion.y)
      eyes.fov = T.MathUtils.radToDeg(2 * Math.atan((Math.max(2.35, (1.56 * h) / w) * genieScale) / dz))
      eyes.setViewOffset(w, h, 0, -0.1 * h, w, h)
      eyes.updateProjectionMatrix()
    } else if (me) {
      eyes.position.set(me.x, 1.1, me.y)
      eyes.rotation.y = -yaw
      eyes.aspect = w / h
      eyes.fov = (2 * Math.atan(h / (scale * 2)) * 180) / Math.PI
      eyes.setViewOffset(w, h, 0, h / 2 - cam.cy, w, h)
      eyes.updateProjectionMatrix()
    } else {
      const dx = w / (2 * scale),
        dy = h / (2 * scale)
      Object.assign(overhead, { left: -dx, right: dx, top: dy, bottom: -dy })
      overhead.position.set(0, 72 * Math.sin(tilt), 72 * Math.cos(tilt))
      overhead.lookAt(0, 0, 0)
      overhead.setViewOffset(w, h, 0, h / 2 - cam.cy, w, h)
      overhead.updateProjectionMatrix()
    }
    const time = f.tick + f.ending
    water.offset.x = reduced ? 0 : time / 2600
    water.offset.y = reduced ? 0 : time / 4500
    for (const p of f.players) {
      const a = (actors[p.index] ??= actor(p))
      const fall = p.out ? (time - p.out) / hz : 0
      a.shade.visible = !p.out && p !== me && (!champion || p === champion)
      a.shade.position.set(p.x, 0.018, p.y)
      a.group.visible = p !== me && (!champion || p === champion) && (!p.out || (!reduced && fall < 0.62))
      if (!a.group.visible) continue
      const drift = fall * 2.8 * a.group.scale.x
      a.group.position.set(
        p.x * (1 + drift / reach),
        -10 * fall * fall * a.group.scale.y,
        p.y * (1 + drift / reach),
      )
      a.group.rotation.y = -p.yaw
      // Sample the pose on the match clock. Never quantize steering or the camera.
      const won = f.winner === (p.genie ? 'genie' : 'humans')
      if (p.out) a.animate('fall', fall, reduced)
      else if (won) a.animate('danse', f.ending / hz, reduced)
      else if (time - p.hit < 22 && p.hit >= p.shot) a.animate('hit', (time - p.hit) / hz, reduced)
      else if (p.shot > p.hit && time - p.shot < (p.genie ? 24 : 10))
        a.animate('fire', (time - p.shot) / hz, reduced)
      else a.animate(p.moving && !f.winner ? 'run' : 'idle', time / hz, reduced)
    }
    for (const { body, shade, weapon } of drops) {
      // Keep the sight line clear when passing a pickup with a full slot.
      const near = me && Math.hypot(body.position.x - me.x, body.position.z - me.y) < 1.25
      body.visible = shade.visible = !near && !champion && f.pickups.includes(weapon)
      body.rotation.y = 1.1 + (reduced ? 0 : Math.floor(time / 5) * 0.12)
      body.position.y = 1 + (reduced ? 0 : 0.11 * Math.sin(time / 16))
    }
    for (const shot of shots) shot.visible = false
    if (!champion)
      for (const [i, b] of f.balls.entries()) {
        if (!shots[i]) {
          shots[i] = ball.clone()
          world.add(shots[i])
        }
        const shot = shots[i]
        const source = projectiles[b.weapon ?? 'snow']
        shot.geometry = source.geometry
        shot.material = source.material
        shot.scale.setScalar(b.weapon ? (b.weapon === 'bomb' ? 0.95 : 0.68) : projectileRadius(b) / 0.35)
        shot.rotation.y = b.weapon ? -(b.yaw ?? 0) - Math.PI / 2 : 0
        shot.visible = !me || Math.hypot(b.x - me.x, b.y - me.y) > (b.weapon ? 1.2 : 3 * projectileRadius(b))
        shot.position.set(b.x, 1.1, b.y)
      }
    renderer.render(world, me || champion ? eyes : overhead)
  }
}
