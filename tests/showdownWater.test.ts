import { expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeRider } from '../src/showdown/rider'
import { ocean, waterImpact } from '../src/showdown/water'

it('blends the shipped clips as the rider accelerates, falls and floats', async () => {
  // Exercise the real skeletons and mixer without decoding images in Node.
  vi.stubGlobal('self', globalThis)
  const loader = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, ready) => {
    const texture = new T.Texture()
    ready?.(texture)
    return texture
  })
  const actions = vi.spyOn(T.AnimationMixer.prototype, 'clipAction')
  try {
    const bytes = await readFile('src/showdown/bumper.glb')
    const models = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
    for (let seat = 0; seat < 7; seat++) {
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
      rider.fall(0.7, 0.9, () => -0.24)
      expect(weight('Fall')).toBeGreaterThan(0)
      expect(weight('Run')).toBeGreaterThan(0)
      rider.fall(1.1, 0.9, () => -0.24)
      expect(weight('Float')).toBe(1)
      expect(rider.group.getObjectByName('Blooper')!.visible).toBe(true)
    }
  } finally {
    actions.mockRestore()
    loader.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('keeps a floating rider on the moving mesh, including both halves of a wave cell', () => {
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
})

it('holds the splash during pause, then clears both sheets when the sequence ends', () => {
  const loader = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(() => new T.Texture())
  try {
    const effect = waterImpact()
    const [ring, spray] = effect.group.children as T.Sprite[]
    effect.show(-0.05, -0.22)
    expect(spray.visible).toBe(false)
    effect.show(0, -0.22)
    expect(spray.visible).toBe(true)
    expect(ring.visible).toBe(false)
    effect.show(0.215, -0.2)
    const offset = spray.material.map!.offset.clone()
    expect(ring.visible).toBe(true)
    effect.show(0.215, -0.2)
    expect(spray.material.map!.offset).toEqual(offset)
    effect.show(0.3, -0.19)
    expect(spray.material.map!.offset).not.toEqual(offset)
    effect.show(0.6, -0.21)
    expect(spray.visible || ring.visible).toBe(false)
  } finally {
    loader.mockRestore()
  }
})
