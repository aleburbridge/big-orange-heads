import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { drop, rescueSeconds, type Fall } from './arena'
import { waterImpact } from './water'

const cast = ['Mario', 'Luigi', 'Peach', 'Yoshi', 'Wario', 'DK', 'Toad']
const skins = ['Ball', 'Ball1', 'Ball2', 'Ball3', 'Ball4', 'Ball5', 'Ball', 'Ball1']

const actions = ['Idle', 'Walk', 'Run', 'Fall', 'Float'] as const
type Action = (typeof actions)[number]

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

export function makeRider(gltf: GLTF, index: number) {
  // Only the opening showdown can field eight riders. Reuse a rider with a different ball.
  const name = cast[index % cast.length]
  const rider = lit(gltf.scene.getObjectByName(name)!.clone())
  const bounds = new T.Box3().setFromObject(rider)
  const size = (name === 'Toad' ? 0.19 : 0.235) / (bounds.max.y - bounds.min.y)
  rider.scale.setScalar(size)
  rider.position.y = -bounds.min.y * size - 0.009
  const mixer = new T.AnimationMixer(rider)
  const motions = actions.map((kind) => {
    const action = mixer.clipAction(T.AnimationClip.findByName(gltf.animations, name + kind)!)
    action.weight = 0
    return action.play()
  })
  motions[0].weight = 1
  // The game blends changes of gait over ten frames and settles into idle
  // over thirty. Interpolate from the actual pose even if a turn interrupts it.
  let gait = 0
  let transition = 0
  const weights = motions.map((action) => action.weight)
  function pose(kind: Action, elapsed: number) {
    const next = actions.indexOf(kind)
    if (next !== gait) {
      gait = next
      transition = 0
      motions.forEach((action, i) => {
        weights[i] = action.weight
      })
      if (!weights[next]) motions[next].time = 0
    }
    const duration = kind === 'Idle' || kind === 'Fall' ? 0.5 : kind === 'Float' ? 0.25 : 10 / 60
    transition = Math.min(1, transition + elapsed / duration)
    motions.forEach((action, i) => {
      action.weight = T.MathUtils.lerp(weights[i], i === gait ? 1 : 0, transition)
      action.enabled = action.weight > 0
    })
    mixer.update(elapsed)
  }
  const body = new T.Group()
  body.add(rider)
  const ball = lit(gltf.scene.getObjectByName(skins[index])!.clone())
  ball.rotation.set(-0.35, index * 0.57, 0.31)
  const group = new T.Group()
  group.add(body, ball)
  // The pickup plays only for a rider who has already left the simulation.
  const pickup = lit(gltf.scene.getObjectByName('Blooper')!.clone()) as T.Mesh
  pickup.scale.setScalar(0.0014)
  pickup.visible = false
  const impact = waterImpact()
  group.add(pickup, impact.group)
  const velocity = new T.Vector2()
  const axis = new T.Vector3()
  let previous: { x: number; y: number } | undefined
  let lastSeen = 0
  let lastFall: number | undefined
  function fall(time: number, path: Fall, height: (x: number, z: number) => number) {
    if (time === lastFall) return
    const { x, y, r, vx, vy, start, splash } = path
    const t = time - start
    if (t > rescueSeconds) {
      group.visible = false
      return
    }
    // A reconnect can receive its first snapshot in midair.
    if (!previous) move(x, y, r, start)
    const dt = time - (lastFall ?? lastSeen)
    lastFall = time
    const age = time - splash
    const landingX = x + vx * (splash - start)
    const z = y + vy * (splash - start)
    group.position.set(landingX, 0, z)
    impact.show(age, height(landingX, z))
    ball.visible = age < 0.12
    if (ball.visible) {
      ball.position.set(vx * age, r - drop(t), vy * age)
      ball.rotateOnWorldAxis(axis.set(vy, 0, -vx).normalize(), (Math.hypot(vx, vy) * dt) / r)
    }
    if (age < 0) {
      body.position.copy(ball.position)
      body.position.y += r
      pose('Fall', dt)
      return
    }
    pose('Float', dt)
    // Swim in from the nearer side, reach out, then paddle off with the rider.
    const side = landingX >= 0 ? 1 : -1
    const approach = Math.max(0, 1 - age / 1.15)
    const reach = T.MathUtils.smoothstep(age, 1.1, 1.4)
    const away = Math.max(0, age - 1.5) * 1.4
    const swim = (1 - Math.cos(age * 5 * Math.PI)) / 2
    const shift = side * away
    const bob = height(landingX + shift, z)
    body.position.set(shift, bob - 0.036 + 0.07 * reach + 0.01 * swim, 0)
    body.rotation.y = Math.atan2(Math.sin(body.rotation.y), Math.cos(body.rotation.y)) * Math.exp(-dt * 9)
    pickup.visible = true
    const offset = side * (0.14 + 1.55 * approach + away)
    pickup.position.set(offset, height(landingX + offset, z) - 0.055 + 0.02 * swim, 0)
    const shapes = pickup.morphTargetInfluences!
    shapes[0] = swim * (1 - reach)
    const arm = side < 0 ? 1 : 3
    shapes[arm] = reach * (1 - swim)
    shapes[arm + 1] = reach * swim
  }
  function move(x: number, y: number, r: number, time: number) {
    group.visible = true
    if (previous && time === lastSeen) return
    const dt = previous ? time - lastSeen : 0
    lastSeen = time
    group.position.set(x, 0, y)
    ball.position.y = r
    ball.scale.setScalar(r / 65.5)
    body.position.y = 2 * r
    const dx = x - (previous?.x ?? x),
      dy = y - (previous?.y ?? y)
    const distance = Math.hypot(dx, dy)
    if (!previous) body.rotation.y = Math.atan2(-x, -y)
    if (dt > 0) velocity.set(dx / dt, dy / dt)
    if (distance > 0) {
      ball.rotateOnWorldAxis(axis.set(dy, 0, -dx).normalize(), distance / r)
      const turn = Math.atan2(dx, dy) - body.rotation.y
      const limit = (dt * 60 * Math.PI) / 6
      body.rotation.y += T.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -limit, limit)
    }
    // Original gait thresholds use the sum of motion on both axes per frame.
    const speed = ((Math.abs(velocity.x) + Math.abs(velocity.y)) * 500) / 60
    pose(speed > 8 ? 'Run' : speed > 1 ? 'Walk' : 'Idle', dt)
    previous = { x, y }
  }
  return { group, move, fall }
}
