import { afterEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { worldAssets } from '../src/worldAssets'

const empty = JSON.stringify({ asset: { version: '2.0' }, scenes: [{}] })
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('retries failed downloads and decodes, then reuses only the bytes for the same preview', async () => {
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response('invalid'))
    .mockImplementation(async () => new Response(empty))
  const preview = {} as HTMLElement
  const first = new AbortController()
  const second = new AbortController()
  const a = worldAssets(first.signal, preview)
  await expect(a.model('ice.glb')).rejects.toThrow('ice.glb HTTP 503')
  await expect(a.model('ice.glb')).rejects.toThrow()
  const model = await a.model('ice.glb')
  const b = worldAssets(second.signal, preview)
  const next = await b.model('ice.glb')
  expect(next.scene).not.toBe(model.scene)
  expect(fetch).toHaveBeenCalledTimes(3)
  first.abort()
  await worldAssets(second.signal).model('ice.glb')
  expect(fetch).toHaveBeenCalledTimes(4)
  second.abort()
})

it('preserves independent terrain channels and keeps ordinary textures in sRGB', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(empty))
  const close = vi.fn()
  const decode = vi.fn(async () => ({ close }))
  vi.stubGlobal('createImageBitmap', decode)
  const controller = new AbortController()
  const { texture } = worldAssets(controller.signal)
  const weights = await texture('terrain.webp', 'data')
  expect(decode).toHaveBeenCalledWith(expect.any(Blob), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  expect(weights.colorSpace).toBe(T.NoColorSpace)
  expect(weights.wrapS).toBe(T.ClampToEdgeWrapping)
  const snow = await texture('snow1.webp')
  expect(snow.colorSpace).toBe(T.SRGBColorSpace)
  expect(snow.wrapS).toBe(T.RepeatWrapping)
  controller.abort()
  expect(close).toHaveBeenCalledTimes(2)
})

it('disposes cloned meshes and shared bitmap textures once, including models decoded after stop', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(empty))
  const controller = new AbortController()
  const { world, model, texture } = worldAssets(controller.signal)
  const close = vi.fn()
  vi.stubGlobal('createImageBitmap', async () => ({ close }))
  const map = await texture('ice.jpg')
  const original = await model('ice.glb')
  const mesh = new T.Mesh(new T.BufferGeometry(), [
    new T.MeshBasicMaterial({ map }),
    new T.MeshBasicMaterial({ map: map.clone() }),
  ])
  const release = [mesh.geometry, ...mesh.material, map, mesh.material[1].map!].map((value) =>
    vi.spyOn(value, 'dispose'),
  )
  original.scene.add(mesh)
  world.add(mesh.clone())
  const late = await new GLTFLoader().parseAsync(empty, '')
  const bitmap = { close: vi.fn() }
  const lateMap = new T.Texture()
  lateMap.image = bitmap
  late.scene.add(new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ map: lateMap })))
  vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockImplementationOnce(async () => {
    controller.abort()
    return late
  })
  await expect(model('bonus.glb')).rejects.toMatchObject({ name: 'AbortError' })
  for (const dispose of release) expect(dispose).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
  expect(bitmap.close).toHaveBeenCalledOnce()
})
