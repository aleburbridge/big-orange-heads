import * as T from 'three'
import splash from './splash.png'
import wake from './wake.png'

// The original grid has 400-unit cells, a 40-unit swell and a quarter
// cycle between neighbours. Extend the grid to cover wider displays.
const cell = 400 / 500
const segments = 24
const seaLevel = -120 / 500
const originZ = -350 / 500
export const oceanBackground = 0x002080

export function ocean(models: T.Object3D) {
  const group = new T.Group()
  const span = cell * segments
  const surface = new T.PlaneGeometry(span, span, segments, segments)
  surface.rotateX(-Math.PI / 2)
  group.position.set(0, seaLevel, originZ)
  const positions = surface.getAttribute('position') as T.BufferAttribute
  positions.setUsage(T.DynamicDrawUsage)

  function layer(name: string, tint: number, alpha: number, order: number) {
    const source = models.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
    const material = source.material.clone()
    const map = source.material.map!.clone()
    map.repeat.set(name === 'Foam' ? -segments : segments, -segments)
    material.map = map
    material.color.setHex(tint)
    material.transparent = true
    material.side = T.FrontSide
    material.alphaTest = 0
    material.opacity = alpha / 255
    material.depthWrite = false
    const mesh = new T.Mesh(surface, material)
    mesh.renderOrder = order
    group.add(mesh)
    return map
  }
  // The two passes share vertices. The blue mask stays anchored to the
  // swell while the color texture slides over it and the submerged rock.
  layer('Foam', 0x1e5ebc, 176, -2)
  const sea = layer('Sea', 0xb2b2b2, 160, -1)
  let last = -1
  function update(time: number) {
    const frame = Math.floor(time * 60)
    if (frame === last) return
    last = frame
    // Four degrees per frame. A strip of four samples repeats diagonally.
    const phase = ((frame % 90) * Math.PI) / 45
    const sin = Math.sin(phase),
      cos = Math.cos(phase)
    const heights = [-sin, -cos, sin, cos].map((v) => Math.trunc(v * 40) / 500)
    for (let i = 0; i < positions.count; i++) {
      const k = i % 4 // 25 vertices per row advances the next row by one phase.
      positions.setY(i, heights[k])
    }
    positions.needsUpdate = true
    const scroll = Math.floor(((frame % 80) * 1024) / 80) / 1024
    sea.offset.set(scroll, scroll)
  }
  // Interpolate on the very same triangle that the renderer draws.
  function height(x: number, z: number) {
    const u = T.MathUtils.clamp(x / cell + segments / 2, 0, segments - 1)
    const v = T.MathUtils.clamp((z - originZ) / cell + segments / 2, 0, segments - 1)
    const row = segments + 1
    const i = Math.floor(v) * row + Math.floor(u)
    const f = (u % 1) + (v % 1)
    // Opposite ends of the shared diagonal have the same phase.
    return (
      seaLevel +
      (f <= 1
        ? T.MathUtils.lerp(positions.getY(i), positions.getY(i + 1), f)
        : T.MathUtils.lerp(positions.getY(i + 1), positions.getY(i + 1 + row), f - 1))
    )
  }
  return { group, update, height }
}

// Both cartridge effects use 4 x 4 sprite sheets, with longer holds
// for the opening frames. The anchor is the bottom of the spray.
export function waterImpact() {
  const group = new T.Group()
  function sheet(url: string, size: number, durations: number[]) {
    const map = new T.TextureLoader().load(url)
    map.repeat.set(0.25, 0.25)
    map.colorSpace = T.SRGBColorSpace
    const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, transparent: true }))
    sprite.visible = false
    sprite.center.y = url === wake ? 0.32 : 0.09
    if (url === wake) {
      sprite.material.opacity = 0.78
      sprite.position.z = 0.16
    }
    sprite.scale.setScalar(size)
    group.add(sprite)
    return (elapsed: number) => {
      let frame = Math.floor(elapsed * 60)
      const index = durations.findIndex((hold) => (frame -= hold) < 0)
      sprite.visible = elapsed >= 0 && index >= 0
      if (sprite.visible) map.offset.set((index % 4) / 4, 0.75 - Math.floor(index / 4) / 4)
    }
  }
  const ring = sheet(wake, 0.55, [3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
  const spray = sheet(splash, 0.46, [3, 3, 3, 3, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2])
  function show(time: number, height: number) {
    group.position.y = height + 0.02
    spray(time)
    ring(time - 0.05)
  }
  return { group, show }
}
