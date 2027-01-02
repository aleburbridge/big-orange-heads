import { expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeRider } from '../src/showdown/rider'
import { ocean } from '../src/showdown/water'

it('keeps the animated rider afloat on both halves of a moving wave', async () => {
  await checkClipWeights()
  checkWaveContact()
})

async function checkClipWeights() {
  // Exercise the real skeletons and mixer without decoding images in Node.
  vi.stubGlobal('self', globalThis)
  const loader = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, ready) => {
    const texture = new T.Texture()
    ready?.(texture)
    return texture
  })
  const actions = vi.spyOn(T.AnimationMixer.prototype, 'clipAction')
  try {
    const bytes = await readFile('assets/models/showdown/bumper.glb')
    const models = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
    for (let seat = 0; seat < 8; seat++) {
      actions.mockClear()
      const rider = makeRider(models, seat)
      function weight(motion: string) {
        const action = actions.mock.results.find(({ value }) => value.getClip().name.endsWith(motion))
        return action?.value.getEffectiveWeight()
      }
      rider.move(0.4, 0, 0.08, 0)
      expect(weight('Idle')).toBe(1)
      rider.move(0.5, 0, 0.08, 0.25)
      expect(weight('Walk')).toBe(1)
      rider.move(0.9, 0, 0.08, 0.5)
      expect(weight('Run')).toBe(1)
      const path = { seat: seat + 1, x: 0.9, y: 0, r: 0.08, vx: 1.6, vy: 0, start: 0.5, splash: 0.8 }
      rider.fall(0.7, path, () => -0.24)
      expect(weight('Fall')).toBeGreaterThan(0)
      expect(weight('Run')).toBeGreaterThan(0)
      const pickup = rider.group.getObjectByName('Blooper')!
      expect(pickup.visible).toBe(false)
      rider.fall(path.splash, path, () => -0.24)
      expect(pickup.visible).toBe(true)
      rider.fall(1.1, path, () => -0.24)
      expect(weight('Float')).toBe(1)
    }
  } finally {
    actions.mockRestore()
    loader.mockRestore()
    vi.unstubAllGlobals()
  }
}

function checkWaveContact() {
  const models = new T.Group()
  for (const name of ['Sea', 'Foam']) {
    const mesh = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ map: new T.Texture() }))
    mesh.name = name
    models.add(mesh)
  }
  const sea = ocean(models)
  sea.group.updateMatrixWorld()
  const ray = new T.Raycaster()
  for (const t of [0, 0.25, 0.73, 1.5]) {
    sea.update(t)
    for (const [x, z] of [
      [0.12, 0.2],
      [-0.3, 1.25],
      [1.18, 0.1],
      [-0.4, -1.4],
    ]) {
      ray.set(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0))
      const [hit] = ray.intersectObject(sea.group.children[0])
      expect(sea.height(x, z)).toBeCloseTo(hit.point.y, 5)
    }
  }
  const mark = sea.height(0, -0.7)
  sea.update(1.875)
  // The cartridge truncates heights to whole units at each four-degree step.
  expect(Math.abs(sea.height(0, -0.7) - mark)).toBeCloseTo(39 / 500, 5)
  sea.update(3)
  expect(sea.height(0, -0.7)).toBeCloseTo(mark)
  const [mask, color] = sea.group.children as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[]
  expect(mask.material.map!.offset.toArray()).toEqual([0, 0])
  expect(color.material.map!.offset.toArray()).toEqual([0.25, 0.25])
  expect(color.material.opacity).toBeCloseTo(160 / 255)
  expect(color.material.depthWrite).toBe(false)
}
