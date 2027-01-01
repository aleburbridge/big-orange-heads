import { expect, test } from 'vitest'
import { fingers, fingertip, handMesh } from '../../genie/props'
import { poses } from '../../genie/pieces/hands.json'

test('snowball sits between the far thumb and two near fingers as they close', () => {
  expect(poses.snowCup.vertices.slice(0, 8)).toEqual(poses.snowCurl.vertices.slice(0, 8))
  let previous = Infinity
  for (const pose of ['snowRelease', 'snowCurl', 'snowCup'] as const) {
    const front = fingers(pose, 'oni', 'ring', 'little')
    expect(front).toHaveLength(26)
    expect(front.every((f) => handMesh(pose, 'oni').includes(f))).toBe(true)
    const { x, y } = fingertip(pose, 'ring')
    const distance = Math.hypot(x - 252, y - 106)
    expect(distance).toBeLessThan(previous)
    previous = distance
  }
  expect(previous).toBeLessThan(94)
  expect(fingertip('snowCup', 'thumb').x).toBeLessThan(252)
})

test('release turns the whole open hand without stretching it', () => {
  const rest = poses.palm.vertices
  const release = poses.snowRelease.vertices
  const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
  // The two cameras use different zoom levels. Compare all distances in palm units.
  const zoom = distance(rest[0], rest[4]) / distance(release[0], release[4])
  let error = 0
  for (let i = 0; i < rest.length; i++) {
    for (let j = 0; j < i; j++) {
      const change = distance(release[i], release[j]) * zoom - distance(rest[i], rest[j])
      error = Math.max(error, Math.abs(change))
    }
  }
  expect(error).toBeLessThan(0.06)
})
