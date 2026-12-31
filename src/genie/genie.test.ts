import { expect, test } from 'vitest'
import { drama } from './drama'
import { mask, type Facet } from './mask'
import { props } from './props'
import { loadMask } from './render'
import { masks, moodOf, type Mask } from './selection'
import { spring, sway } from './spring'

const triangles = (mesh: Facet[]) => mesh.reduce((sum, face) => sum + face.points.length - 2, 0)
test('the Genie models stay within five percent of Bejeweled', async () => {
  const reference = triangles(mask(0, 0))
  expect(reference).toBe(294)
  const models = {
    lamp: props.lamp.mesh,
    point: props.point.mesh,
    palm: props.palm.mesh,
    glove: props.glove.mesh,
    drama: drama(0),
    tragedy: drama(1),
  }
  for (const [name, mesh] of Object.entries(models))
    expect(Math.abs(triangles(mesh) - reference), name).toBeLessThan(reference * 0.05)
  for (const id of Object.keys(masks) as Mask[]) {
    if (id === 'drama' || id === 'bejeweled') continue
    const mesh = (await loadMask(id))!
    expect(Math.abs(triangles(mesh) - reference), id).toBeLessThan(reference * 0.05)
    expect(mesh.every((f) => f.points.every((p) => p.every(Number.isFinite)))).toBe(true)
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
