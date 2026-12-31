import { expect, it, vi } from 'vitest'
import { drawAnvils } from './anvil'
import { createCourse } from './course'
import { shatterTicks, type Frame } from './match'

vi.mock('./art', () => ({ texture: (key: string) => key, anvilShadow: () => 'shadow' }))

it('grows the warning, textures all four anvil parts and replaces the model with debris on impact', () => {
  const course = createCourse(3915)
  const drop = course.anvils[0]
  const project = () => ({ x: 240, y: 625, scale: 96 })
  function sample(ahead: number, shatter = 0) {
    const operations = {
      globalAlpha: 1,
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      transform() {},
      fillRect() {},
      drawImage: vi.fn(),
      scale: vi.fn(),
    }
    const f = { distance: drop.z - ahead, speed: 8, shatter } as Frame
    for (const front of [false, true]) {
      drawAnvils(operations as unknown as CanvasRenderingContext2D, project, course, f, false, front)
    }
    return operations
  }
  const warning = sample(10)
  const close = sample(1)
  expect(warning.drawImage.mock.calls[0][0]).toBe('shadow')
  expect(close.drawImage.mock.calls[0][0]).toBe('shadow')
  expect(close.scale.mock.calls[0][0]).toBeGreaterThan(warning.scale.mock.calls[0][0])
  expect(close.globalAlpha).toBeGreaterThan(warning.globalAlpha)
  expect(close.globalAlpha).toBeLessThan(0.65)
  const materials = close.drawImage.mock.calls.map(([name]) => name)
  // West and south faces on each part, plus two exposed steps and the top.
  expect(materials.filter((name) => name === 'anvil')).toHaveLength(10)
  expect(materials.filter((name) => name === 'anvil_top')).toHaveLength(1)
  const impact = sample(0, shatterTicks)
  expect(impact.drawImage).toHaveBeenCalled()
  for (const [name, , , w, h] of impact.drawImage.mock.calls) expect([name, w, h]).toEqual(['anvil', 4, 4])
  expect(sample(0).drawImage).not.toHaveBeenCalled()
})
