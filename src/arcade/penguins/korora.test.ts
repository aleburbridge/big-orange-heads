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
    const bytes = await readFile('public/penguins/korora.glb')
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

it('plants alternating feet and keeps the mesh above the ice through the throw, impact and victory hop', async () => {
  const { mesh, scene, pose } = await korora()
  const positions = mesh.geometry.getAttribute('position')
  const v = new T.Vector3()
  function clearance(action: Parameters<typeof pose>[0], tick: number) {
    pose(action, tick / 60, false)
    scene.updateMatrixWorld()
    let floor = Infinity
    const feet = [Infinity, Infinity]
    for (let i = 0; i < positions.count; i++) {
      mesh.getVertexPosition(i, v)
      floor = Math.min(floor, v.y)
      if (positions.getY(i) < 0.06) {
        const side = positions.getX(i) < 0 ? 0 : 1
        feet[side] = Math.min(feet[side], v.y)
      }
    }
    expect(floor).toBeGreaterThanOrEqual(-0.001)
    return feet
  }
  for (let tick = 0; tick < 32; tick += 4) {
    const feet = clearance('run', tick)
    const planted = tick < 16 ? 1 : 0
    expect(feet[planted]).toBeLessThan(0.01)
    expect(feet[1 - planted]).toBeGreaterThan(0.02)
  }
  clearance('fire', 0)
  const arm = scene.getObjectByName('FlipperR')!
  expect(arm.rotation.x).toBeLessThan(0)
  clearance('fire', 6)
  expect(arm.rotation.x).toBeGreaterThan(0)
  clearance('fire', 22)
  expect(arm.rotation.x).toBe(0)
  expect(Math.min(...clearance('hit', 0))).toBeLessThan(0.01)
  expect(Math.min(...clearance('hit', 4))).toBeGreaterThan(0.1)
  expect(Math.min(...clearance('hit', 19))).toBeLessThan(0.01)
  expect(Math.min(...clearance('danse', 90))).toBeGreaterThan(0.15)
  expect(Math.max(...clearance('danse', 119))).toBeLessThan(0.01)
})
