import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'
import { props, handMesh, countingHand } from './props'
import gems from './pieces/gems.json'
import { loadMask } from './render'
import { masks, moodOf, type Mask } from './selection'
import { spring, sway } from './spring'
import { genieFrame } from './timing'
import { smokePalette } from './smoke'

const triangles = (mesh: Facet[]) => mesh.reduce((sum, face) => sum + face.points.length - 2, 0)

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
    for (const part of ['point', 'pinch', 'palm', 'grip', 'count'] as const) {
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
