import { readFile } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { animateKorora } from './korora'

async function korora() {
  // Test the shipped skeleton and weights without decoding its texture in Node.
  vi.stubGlobal('self', globalThis)
  const loader = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, ready) => {
    const texture = new T.Texture()
    ready?.(texture)
    return texture
  })
  try {
    const bytes = await readFile('assets/models/penguins/korora.glb')
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
    const mesh = scene.getObjectByName('Korora') as T.SkinnedMesh
    const pose = animateKorora(scene)
    return { scene, mesh, pose }
  } finally {
    loader.mockRestore()
    vi.unstubAllGlobals()
  }
}

it('holds each drawing, loops the waddle and can seek directly from any action to a still pose', async () => {
  const { scene, mesh, pose } = await korora()
  scene.position.set(-2, 1, 5)
  scene.rotation.y = 0.7
  function draw(action: Parameters<typeof pose>[0], time: number, reduced = false) {
    pose(action, time, reduced)
    scene.updateMatrixWorld()
    return mesh.skeleton.bones.flatMap((bone) => bone.matrixWorld.elements)
  }
  const still = draw('idle', 0)
  const stride = draw('run', 0)
  expect(draw('run', 0.05)).toEqual(stride)
  expect(draw('run', 0.07)).not.toEqual(stride)
  expect(draw('run', 32 / 60)).toEqual(stride)
  for (const action of ['idle', 'run', 'fire', 'hit', 'fall', 'danse'] as const) {
    const first = draw(action, 0)
    const later = draw(action, 0.21)
    expect(later).not.toEqual(first)
    expect(draw(action, 0.21, true)).toEqual(still)
    expect(draw(action, 0.21)).toEqual(later)
    expect(draw('run', 0)).toEqual(stride)
  }
  expect(scene.position.toArray()).toEqual([-2, 1, 5])
  expect(scene.rotation.y).toBe(0.7)
})
