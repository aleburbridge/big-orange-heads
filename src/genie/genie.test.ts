import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'
import hands from './pieces/hands.json'
import { props, handMesh, countingHand, castingHand, fingers, fingertip } from './props'
import gems from './pieces/gems.json'
import { loadMask } from './render'
import { masks, moodOf, type Mask } from './selection'
import { spring, sway } from './spring'
import { genieFrame } from './timing'
import { smokePalette } from './smoke'

const triangles = (mesh: Facet[]) => mesh.reduce((sum, face) => sum + face.points.length - 2, 0)

function area({ points }: Facet) {
  return points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length]
    return sum + x * nextY - y * nextX
  }, 0)
}

test('every rig view fits its canvas with 192 triangles and a matching wrist seam', () => {
  const seam = hands.faces.find((f) => f.at(-1) === 'band')![0] as number
  for (const [pose, { vertices }] of Object.entries(hands.poses)) {
    const part = pose.startsWith('count') ? 'count' : (pose as keyof typeof props)
    const { width, height } = props[part]
    const mesh = part === 'count' ? countingHand('cat', Number(pose.at(-1))) : props[part].mesh
    expect(triangles(mesh), pose).toBe(192)
    expect(
      mesh.filter((f) => f.points.length === 4),
      pose,
    ).toHaveLength(91)
    expect(mesh.some((f) => area(f) > 0) && mesh.some((f) => area(f) < 0), pose).toBe(true)
    expect(
      vertices.every(([x, y, z]) => x > 0 && x < width && y > 0 && y < height && Number.isFinite(z)),
      pose,
    ).toBe(true)
    expect(vertices.slice(seam, seam + 8), pose).toEqual(vertices.slice(0, 8))
  }
})

test('every mask keeps broad four-sided panels and a fitted forehead jewel', async () => {
  for (const id of Object.keys(masks) as Mask[]) {
    const shell = id === 'bejeweled' ? mask(0, 0) : id === 'drama' ? drama(0) : (await loadMask(id))!
    expect(shell.filter((f) => f.points.length === 4).length, id).toBeGreaterThanOrEqual(50)
    if (id === 'bejeweled') {
      expect(triangles(shell)).toBe(294)
      continue
    }
    expect(Math.abs(triangles(shell) - 192), id).toBeLessThan(192 * 0.05)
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

test('each mask colors both hands and smoke without recoloring trim or other players', () => {
  const colors = new Set()
  const palettes = new Set<string>()
  for (const id of Object.keys(masks) as Mask[]) {
    const opal = smokePalette(id, 'opal')
    const amber = smokePalette(id, 'amber')
    palettes.add(opal.strands.join())
    if (id === 'bejeweled') {
      expect(amber.strands).not.toEqual(opal.strands)
      expect(amber.glow).not.toBe(opal.glow)
    } else expect(amber).toEqual(opal)
    const shades = new Set()
    for (const part of Object.keys(props) as (keyof typeof props)[]) {
      if (part === 'lamp') continue
      const mesh = handMesh(part, id)
      const shell = props[part].mesh.findIndex((f) => f.surface === 'shell')
      const color = mesh[shell].surface
      if (id === 'cat') expect(color).toBe(0x909cb1)
      if (id === 'oni') expect(color).toBe(0xd22215)
      if (id === 'plague') expect(color).toBe(0x532446)
      expect(props[part].mesh[shell].surface).toBe('shell')
      for (const surface of ['band', 'stone']) {
        const trim = props[part].mesh.filter((f) => f.surface === surface)
        expect(trim.length).toBeGreaterThan(0)
        expect(mesh.filter((f) => f.trim === surface).map((f) => f.points)).toEqual(trim.map((f) => f.points))
      }
      shades.add(color)
      colors.add(color)
    }
    expect(shades.size, id).toBe(1)
  }
  expect(palettes.size).toBe(Object.keys(masks).length)
  expect(colors.size).toBe(Object.keys(masks).length)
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

test('the thumb meets the hat brim and leaves room for the knight', () => {
  for (const part of ['brim', 'pinch'] as const) {
    const thumb = fingertip(part, 'thumb')
    const index = fingertip(part, 'index')
    const gap = Math.hypot(thumb.x - index.x, thumb.y - index.y)
    expect(gap).toBeLessThan(part === 'brim' ? 20 : 90)
    if (part === 'pinch') expect(gap).toBeGreaterThan(65)
    const near = fingers(part, 'oni', 'thumb')
    expect(covered(near, thumb.x, thumb.y)).toBe(true)
    expect(covered(near, index.x, index.y)).toBe(false)
  }
})

test('the two side-on poses curl all five fingertips into distinct zap origins', () => {
  expect(hands.poses.spell.vertices.slice(0, 8)).toEqual(hands.poses.cast.vertices.slice(0, 8))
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
  const counts = ['count0', 'count1', 'count2', 'count3', 'count4', 'count5'] as const
  for (const [count, pose] of counts.entries()) {
    const mesh = countingHand('cat', count)
    for (const [i, digit] of (['index', 'middle', 'ring', 'little', 'thumb'] as const).entries()) {
      const { x, y } = fingertip(pose, digit)
      expect(digit === 'thumb' ? x < 50 : y < 150, pose + ' ' + digit).toBe(i < count)
      expect(covered(mesh, x, y)).toBe(true)
    }
    expect(mesh.filter((f) => f.trim)).toEqual(handMesh('count', 'cat').filter((f) => f.trim))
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
test('samples spring and sway on a steady 20 fps clock', () => {
  expect(spring(0)).toBe(0)
  expect(spring(0.73)).toBeGreaterThan(1)
  expect(spring(0.73)).toBeLessThan(1.01)
  expect(spring(1)).toBe(1)
  expect([0, 2, 4, 6, 8].map((t) => sway(t, 8))).toEqual([0, 1, 0, -1, 0])

  for (const hz of [60, 90, 120, 144]) {
    const poses = Array.from({ length: hz }, (_, i) => genieFrame((i * 1000) / hz))
    expect([...new Set(poses)]).toEqual(Array.from({ length: 20 }, (_, i) => i * 50))
  }
  expect([0, 49, 50, 213].map(genieFrame)).toEqual([0, 0, 50, 200])
})
