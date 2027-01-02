import { expect, it, vi } from 'vitest'
import { drawAnvils } from './anvil'
import { blocks, drawBlock } from './blocks'
import { shatterTicks, type Frame } from './match'

vi.mock('./art', () => ({ texture: (key: string) => key, anvilShadow: () => 'shadow' }))

// Give each texture a separate channel so the real rasterizer can be
// checked with an in-memory canvas, including hidden and overlapping faces.
vi.mock('./worldTextures', () => ({
  surface: () => {
    const canvas = { pixels: new Uint8ClampedArray() }
    let channel = -1
    return {
      canvas,
      drawImage(name: string) {
        channel = ['anvil', 'anvil_top', 'oak_planks'].indexOf(name)
      },
      getImageData() {
        const data = new Uint8ClampedArray(16 * 16 * 4)
        for (let i = 0; i < 256; i++) data[i * 4 + channel] = 1 + i
        return { data }
      },
      createImageData(w: number, h: number) {
        return { data: new Uint8ClampedArray(w * h * 4) }
      },
      putImageData(
        image: ImageData,
        _x: number,
        _y: number,
        _left: number,
        _top: number,
        w: number,
        h: number,
      ) {
        const stride = Math.sqrt(image.data.length / 4)
        canvas.pixels = new Uint8ClampedArray(w * h * 4)
        for (let row = 0; row < h; row++)
          canvas.pixels.set(image.data.subarray(row * stride * 4, (row * stride + w) * 4), row * w * 4)
      },
    }
  },
}))

function channelCount(pixels: Uint8ClampedArray, channel: number) {
  let count = 0
  for (let i = channel; i < pixels.length; i += 4) if (pixels[i]) count++
  return count
}

it('projects each falling anvil at the runner impact position through shattering', () => {
  checkFallAndShatter()

  for (const lane of [-1, 0, 1] as const) {
    const c = {
      canvas: { width: 480, height: 854 },
      save() {},
      restore() {},
      scale() {},
      translate: vi.fn(),
      drawImage: vi.fn(),
      fillRect() {},
    }
    const ctx = c as unknown as CanvasRenderingContext2D
    for (const [distance, camera, speed, recovering, landing] of [
      [17, 17, 6, 0, 23],
      [103, 103, 11, 0, 114],
      [17, 15, 6, 30, 20],
      [103, 101, 11, 90, 103],
      [25, 25, 8, 30, 29], // Only half a second of running left.
      [69, 66, 9, 100, 69], // Camera still gliding, cat returning to block 69.
      [69, 69, 9, 100, 69], // Reduced motion, with the camera already there.
    ]) {
      const f = { distance, speed, recovering, tick: 500, anvil: { lane, impact: 560 } } as Frame
      const project = vi.fn((lane: number, ahead: number) => ({
        x: 240 + 100 * lane,
        y: camera + ahead,
        scale: 1,
      }))
      c.drawImage.mockClear()
      drawAnvils(ctx, project, f, camera === distance, false, camera)
      expect(project).toHaveBeenNthCalledWith(1, lane, landing - camera)
      expect(c.translate).toHaveBeenLastCalledWith(240 + 100 * lane, landing)
      expect(c.drawImage.mock.calls[0][0]).toBe('shadow')
    }
    // Impact is determined by the deadline even if the camera is behind.
    const f = {
      distance: 69,
      speed: 9,
      recovering: 40,
      tick: 560,
      anvil: { lane, impact: 560 },
      shatter: shatterTicks,
      shatterAt: 68,
    } as Frame
    const project = vi.fn(() => ({ x: 240, y: 635, scale: 1 }))
    c.drawImage.mockClear()
    drawAnvils(ctx, project, f, false, true, 67)
    expect(project).toHaveBeenCalledWith(lane, 1)
    expect(c.drawImage.mock.calls[0][0]).toBe('anvil')
  }
})

function checkFallAndShatter() {
  const drop = { lane: 0, z: 35 }
  const project = (_lane: number, ahead: number, y = 0, x = 0) => {
    const scale = 566 / (5.9 + ahead)
    return { x: 240 + x * scale, y: 104 + (5.5 - y) * scale, scale }
  }
  function sample(ahead: number, shatter = 0) {
    const operations = {
      canvas: { width: 480, height: 854 },
      globalAlpha: 1,
      save() {},
      restore() {},
      translate() {},
      fillRect() {},
      drawImage: vi.fn(),
      scale: vi.fn(),
    }
    const f = {
      anvil: { lane: 0, impact: (60 * ahead) / 8 },
      tick: 0,
      distance: drop.z - ahead,
      speed: 8,
      shatter,
    } as Frame
    for (const front of [false, true]) {
      drawAnvils(operations as unknown as CanvasRenderingContext2D, project, f, false, front)
    }
    const block = operations.drawImage.mock.calls.find(([img]) => img.pixels)
    return { ...operations, pixels: block?.[0].pixels }
  }
  const warning = sample(10)
  const close = sample(1)
  expect(warning.drawImage.mock.calls[0][0]).toBe('shadow')
  expect(close.drawImage.mock.calls[0][0]).toBe('shadow')
  expect(close.scale.mock.calls[0][0]).toBeGreaterThan(warning.scale.mock.calls[0][0])
  expect(close.globalAlpha).toBeGreaterThan(warning.globalAlpha)
  expect(close.globalAlpha).toBeLessThan(0.65)
  const overhead = sample(5)
  expect(blocks.anvil.vertices).toHaveLength(4 * 8)
  expect(channelCount(overhead.pixels, 0)).toBeGreaterThan(0)
  expect(channelCount(overhead.pixels, 1)).toBe(0)
  expect(channelCount(close.pixels, 0)).toBeGreaterThan(0)
  expect(channelCount(close.pixels, 1)).toBeGreaterThan(0)
  const impact = sample(0, shatterTicks)
  expect(impact.drawImage).toHaveBeenCalled()
  for (const [name, , , w, h] of impact.drawImage.mock.calls) expect([name, w, h]).toEqual(['anvil', 4, 4])
  expect(sample(0).drawImage).not.toHaveBeenCalled()
}

it('matches textured triangles for the post, both rail directions and clipped edges', () => {
  for (const width of [160, 240]) {
    const height = Math.ceil((854 * width) / 480)
    const c = { canvas: { width, height } } as CanvasRenderingContext2D
    for (const [block, yaw] of [
      [blocks.post, 0],
      [blocks.connected, 0],
      [blocks.connected, Math.PI],
    ] as const) {
      for (const offset of [-2.5, -1.9, 1.9, 2.5]) {
        const project = (x: number, y: number, z: number) => {
          const scale = 566 / (5.89 - z)
          return { x: 240 + (offset + x) * scale, y: 104 + (5.53 - y) * scale, scale }
        }
        const actual = new Uint32Array(width * height).fill(42)
        const expected = actual.slice()
        drawBlock(c, block, project, yaw, actual)
        // An unrecognized copy uses the generic triangle renderer.
        drawBlock(c, { ...block }, project, yaw, expected)
        expect(actual.some((pixel) => pixel !== 42)).toBe(true)
        expect(actual.every((pixel, i) => pixel === expected[i])).toBe(true)
      }
    }
  }
})
