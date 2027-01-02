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

it('grows the warning, textures all four anvil parts and replaces the model with debris on impact', () => {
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
})

it('places the selected lane ahead of each camera using that runner’s speed', () => {
  const c = {
    canvas: { width: 480, height: 854 },
    save() {},
    restore() {},
    scale() {},
    translate: vi.fn(),
    drawImage() {},
  }
  for (const [distance, speed] of [
    [17, 6],
    [103, 11],
  ]) {
    const f = { distance, speed, tick: 500, anvil: { lane: -1, impact: 560 } } as Frame
    const project = vi.fn((lane: number, ahead: number) => ({
      x: 240 + 100 * lane,
      y: distance + ahead,
      scale: 1,
    }))
    drawAnvils(c as unknown as CanvasRenderingContext2D, project, f, false, false)
    expect(project).toHaveBeenNthCalledWith(1, -1, speed)
    expect(c.translate).toHaveBeenLastCalledWith(140, distance + speed)
    // A gliding camera trails the respawn by two blocks. The shadow
    // remains visible even if the runner won't move before impact.
    for (const recovering of [30, 90]) {
      drawAnvils(
        c as unknown as CanvasRenderingContext2D,
        project,
        { ...f, recovering },
        false,
        false,
        distance - 2,
      )
      expect(c.translate).toHaveBeenLastCalledWith(140, distance + 2 + (recovering === 30 ? speed / 2 : 0))
    }
  }
})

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
