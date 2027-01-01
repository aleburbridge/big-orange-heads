import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'
import palm from './pieces/palm.json'
import { props, handMesh, countingHand, castingHand, spellFrames } from './props'
import gems from './pieces/gems.json'
import { loadMask } from './render'
import { masks, moodOf, type Mask } from './selection'
import { spring, sway } from './spring'
import { genieFrame } from './timing'
import { smokePalette } from './smoke'

const triangles = (mesh: Facet[]) => mesh.reduce((sum, face) => sum + face.points.length - 2, 0)
test('Stephane keeps its original panels and triangle count', () => {
  const original = mask(0, 0)
  expect(original).toHaveLength(162)
  expect(triangles(original)).toBe(294)
})

test('other Genie models stay within five percent of Polygon Captain Falcon', async () => {
  const reference = 180 + 12 // Spherical and linear meshes in captainfalcon.glb
  const models: Record<string, Facet[]> = {
    lamp: props.lamp.mesh,
    point: props.point.mesh,
    pinch: props.pinch.mesh,
    palm: props.palm.mesh,
    grip: props.grip.mesh,
    spell: props.spell.mesh,
    count: props.count.mesh,
    drama: drama(0),
    tragedy: drama(1),
  }
  for (const id of Object.keys(masks) as Mask[]) {
    if (id !== 'bejeweled' && !(id in models)) models[id] = (await loadMask(id))!
  }
  for (const [name, mesh] of Object.entries(models)) {
    expect(Math.abs(triangles(mesh) - reference), name).toBeLessThan(reference * 0.05)
    expect(
      mesh.every((f) => f.points.every((p) => p.every(Number.isFinite))),
      name,
    ).toBe(true)
  }
})

test('the brass lamp keeps a spout opening and a plain bowl', () => {
  const lamp = props.lamp.mesh
  expect(lamp.some((f) => f.surface === 'stone' || f.surface === 'jewel')).toBe(false)
  const opening = lamp.find((f) => f.surface === 'shadow')
  expect(opening?.points.every(([x, y]) => x < 80 && y < 100)).toBe(true)
})

test.each(['lamp', 'point', 'pinch', 'palm', 'grip', 'count'] as const)(
  '%s keeps broad front-facing panels',
  (part) => {
    const { mesh } = props[part]
    expect(mesh.filter((f) => f.points.length === 4).length).toBeGreaterThanOrEqual(50)
    // The renderer culls reversed panels. The open shell faces the viewer in canvas coordinates.
    for (const { points } of mesh) {
      const area = points.reduce((sum, [x, y], i) => {
        const [nextX, nextY] = points[(i + 1) % points.length]
        return sum + x * nextY - y * nextX
      }, 0)
      expect(area).toBeGreaterThan(0)
    }
  },
)

test('every mask keeps broad four-sided panels and a fitted forehead jewel', async () => {
  for (const id of Object.keys(masks) as Mask[]) {
    const shell = id === 'bejeweled' ? mask(0, 0) : id === 'drama' ? drama(0) : (await loadMask(id))!
    expect(shell.filter((f) => f.points.length === 4).length, id).toBeGreaterThanOrEqual(50)
    if (id === 'bejeweled') continue
    const gem = gems[id]
    expect(
      gem.faces.filter((f) => f.at(-1) === 'jewel'),
      id,
    ).toHaveLength(14)
    expect(
      gem.faces.filter((f) => f.at(-1) === 'rim'),
      id,
    ).toHaveLength(12)
    expect(gem.center[1], id).toBeLessThan(400)
    expect(gem.center[0], id).toBe(0)
  }
})

test('each mask colors both hands without recoloring the trim or other players', () => {
  const colors = new Set()
  for (const id of Object.keys(masks) as Mask[]) {
    const shades = new Set()
    for (const part of ['point', 'pinch', 'palm', 'grip', 'spell', 'count'] as const) {
      const mesh = handMesh(part, id)
      const shell = props[part].mesh.findIndex((f) => f.surface === 'shell')
      const color = mesh[shell].surface
      if (id === 'cat') expect(color).toBe(0x909cb1)
      if (id === 'oni') expect(color).toBe(0xd22215)
      if (id === 'plague') expect(color).toBe(0x532446)
      expect(props[part].mesh[shell].surface).toBe('shell')
      for (const surface of ['gold', 'stone']) {
        const trim = props[part].mesh.filter((f) => f.surface === surface)
        expect(trim.length).toBeGreaterThan(0)
        expect(mesh.filter((f) => f.surface === surface)).toEqual(trim)
      }
      shades.add(color)
      colors.add(color)
    }
    expect(shades.size, id).toBe(1)
  }
  expect(colors.size).toBe(Object.keys(masks).length)
})

test('Blender shape keys move the eyes, mouth and Drama expression independently', () => {
  const rest = mask(0, 0)
  const feature = (mesh: Facet[], surface: Facet['surface']) => mesh.filter((f) => f.surface === surface)
  const blink = mask(1, 0)
  const smile = mask(0, 1)
  expect(feature(blink, 'eye')).not.toEqual(feature(rest, 'eye'))
  expect(feature(blink, 'lip')).toEqual(feature(rest, 'lip'))
  expect(feature(smile, 'lip')).not.toEqual(feature(rest, 'lip'))
  expect(feature(smile, 'eye')).toEqual(feature(rest, 'eye'))
  expect(drama(1)).not.toEqual(drama(0))
  expect(mask(0, 0)).toEqual(rest)
})

// A point inside a convex panel lies on the same side of each projected edge.
function covered(mesh: Facet[], x: number, y: number) {
  return mesh.some(({ points }) => {
    const sides = points.map(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    })
    return sides.every((s) => s >= 0) || sides.every((s) => s <= 0)
  })
}

test('every cast frame preserves the original finger lengths and knuckle spacing', () => {
  const ring = (i: number) => [i, i + 1, i + 2, i + 3]
  const digits = Array.from({ length: 4 }, (_, finger) => {
    const i = 33 + finger * 14
    return [ring(20 + finger * 3), ring(i), ring(i + 4), ring(i + 8), [i + 12, i + 13]]
  })
  digits.push([
    [3, 89, 92, 10],
    [91, 90, 93, 94],
    [96, 95, 97, 98],
    [99, 100],
  ])
  function lengths(vertices: number[][]) {
    const center = (indices: number[]) =>
      [0, 1, 2].map((axis) => indices.reduce((sum, i) => sum + vertices[i][axis], 0) / indices.length)
    const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
    const chains = digits.map((digit) => digit.map(center))
    return chains.flatMap((chain, i) => [
      ...chain.slice(1).map((point, j) => distance(point, chain[j])),
      ...chains.slice(0, i).map((other) => distance(chain[0], other[0])),
    ])
  }
  const rest = lengths(palm.vertices)
  for (const { vertices } of spellFrames) {
    // The exporter rounds each coordinate to 0.01 canvas units.
    lengths(vertices).forEach((length, i) => expect(Math.abs(length - rest[i])).toBeLessThan(0.02))
  }
})

test('the two side-on poses curl all five fingertips into distinct zap origins', () => {
  expect(spellFrames).toHaveLength(2)
  const open = castingHand('oni', 0).tips
  const cast = castingHand('oni', 1).tips
  expect(cast).toHaveLength(5)
  for (const [i, tip] of cast.entries()) {
    expect(tip.y).toBeGreaterThan(open[i].y)
    for (const other of cast.slice(0, i)) {
      expect(Math.hypot(tip.x - other.x, tip.y - other.y)).toBeGreaterThan(35)
    }
  }
})

test('the five countdown poses and closed fist show exactly the expected fingers', () => {
  const tips = [
    [94, 107],
    [165, 100],
    [225, 94],
    [280, 125],
    [38, 222],
  ]
  for (let count = 5; count >= 0; count--) {
    const mesh = countingHand('cat', count)
    for (const [i, [x, y]] of tips.entries()) expect(covered(mesh, x, y)).toBe(i < count)
    expect(mesh.filter((f) => f.surface === 'stone' || f.surface === 'gold')).toEqual(
      props.count.mesh.filter((f) => f.surface === 'stone' || f.surface === 'gold'),
    )
  }
})

test('the countdown bangle covers both sides of the wrist below the top rim', () => {
  const { mesh, width } = props.count
  const wrist = mesh.filter((f) => f.surface === 'shell')
  const cuff = mesh.filter((f) => f.surface === 'gold' || f.surface === 'band')
  for (const y of [350, 365]) {
    expect(covered(wrist, width / 2, y)).toBe(true)
    for (let x = 0; x < width; x++) {
      if (covered(wrist, x, y)) expect(covered(cuff, x, y)).toBe(true)
    }
  }
})

test('Stephane leaves a gap between the lips as the smile widens', () => {
  for (const smile of [0, 0.5, 1]) {
    const mesh = mask(0, smile)
    expect(covered(mesh, 0, 730)).toBe(true)
    for (const x of [-70, 0, 70]) expect(covered(mesh, x, 751)).toBe(false)
    expect(covered(mesh, 0, 797)).toBe(true)
  }
})

test('Cat keeps two open eyes on either side of the nose bridge', async () => {
  const mesh = (await loadMask('cat'))!
  expect(covered(mesh, 0, 560)).toBe(true)
  for (const x of [-190, 190]) expect(covered(mesh, x, 560)).toBe(false)
})

test('Drama leaves both eyes and the mouth open throughout the expression change', () => {
  for (const sorrow of [0, 0.5, 1]) {
    const mesh = drama(sorrow)
    expect(covered(mesh, 0, 500)).toBe(true)
    for (const x of [-140, 140]) expect(covered(mesh, x, 400 + 16 * sorrow)).toBe(false)
    expect(covered(mesh, 0, 725 - 45 * sorrow)).toBe(false)
  }
})

test('Drama follows the round result and resets for a new Genie or victory', () => {
  expect(moodOf()).toBe('preview')
  expect(moodOf({ phase: 'wish', winner: 'humans' })).toBe('tragedy')
  expect(moodOf({ phase: 'wish', winner: 'genie' })).toBe('comedy')
  expect(moodOf({ phase: 'showdownReady', winner: 'genie' })).toBe('tragedy')
  expect(moodOf({ phase: 'handoff', winner: 'humans' })).toBe('comedy')
  expect(moodOf({ phase: 'victory', winner: 'humans' })).toBe('comedy')
})
test('the shared spring settles after a small overshoot and loops continuously', () => {
  expect(spring(0)).toBe(0)
  expect(spring(0.73)).toBeGreaterThan(1)
  expect(spring(0.73)).toBeLessThan(1.01)
  expect(spring(1)).toBe(1)
  expect([0, 2, 4, 6, 8].map((t) => sway(t, 8))).toEqual([0, 1, 0, -1, 0])
})

test('smoke follows the mask and only Stephane changes color in Amber mode', () => {
  const palettes = new Set<string>()
  for (const mask of Object.keys(masks) as Mask[]) {
    const opal = smokePalette(mask, 'opal')
    const amber = smokePalette(mask, 'amber')
    palettes.add(opal.strands.join())
    if (mask === 'bejeweled') {
      expect(amber.strands).not.toEqual(opal.strands)
      expect(amber.glow).not.toBe(opal.glow)
    } else expect(amber).toEqual(opal)
  }
  expect(palettes.size).toBe(Object.keys(masks).length)
})

test('Genie poses advance every 50 ms regardless of display refresh rate', () => {
  for (const hz of [60, 90, 120, 144]) {
    const poses = Array.from({ length: hz }, (_, i) => genieFrame((i * 1000) / hz))
    expect([...new Set(poses)]).toEqual(Array.from({ length: 20 }, (_, i) => i * 50))
  }
  expect([0, 49, 50, 213].map(genieFrame)).toEqual([0, 0, 50, 200])
})
