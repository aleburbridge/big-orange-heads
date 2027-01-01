import { radius, railOffset, straightX, straightY, trackPoint } from './raceTrack'

// Extract the original tile art once. The camera never plays the prototype's
// footage, which included a second approach to the course beside the stalls.
function sample(tiles: Uint16Array, sheet: HTMLImageElement, frame: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 224
  const c = canvas.getContext('2d')!
  const start = ((frame - 550) / 5) * 32 * 28
  for (let i = 0; i < 32 * 28; i++) {
    const tile = tiles[start + i]
    c.drawImage(sheet, (tile % 128) * 8, (tile >> 7) * 8, 8, 8, (i % 32) * 8, (i >> 5) * 8, 8, 8)
  }
  return canvas
}

export function scenery(tiles: Uint16Array, sheet: HTMLImageElement) {
  const field = document.createElement('canvas')
  // Keep the edges aligned with the 32-pixel grass tiles beyond the field.
  const extent = (size: number) => Math.ceil((size + radius + 128) / 32) * 32
  field.width = 2 * extent(straightX)
  field.height = 2 * extent(straightY)
  const c = field.getContext('2d')!
  const straight = sample(tiles, sheet, 1025)
  const strip = straight.getContext('2d')!.getImageData(0, 24, 32, 80)
  const pixels = new Uint32Array(strip.data.buffer)
  const map = c.createImageData(field.width, field.height)
  const target = new Uint32Array(map.data.buffer)
  // Wrap the continuous hedge and rail tiles around the same four arcs as the
  // horses. Keep turf in world space so it doesn't stretch on the outer bends.
  for (let y = 0; y < field.height; y++) {
    const dy = Math.abs(y - field.height / 2) - straightY
    for (let x = 0; x < field.width; x++) {
      const dx = Math.abs(x - field.width / 2) - straightX
      const r = dx <= 0 ? dy : dy <= 0 ? dx : Math.sqrt(dx * dx + dy * dy)
      const edge = r - radius
      const v = Math.round(railOffset - Math.abs(edge))
      const i = y * field.width + x
      if (v >= -36 && v < 9) {
        // Fit a whole number of tile repeats between the two straights.
        const repeats = Math.round(((radius + Math.sign(edge) * railOffset) * Math.PI) / 64)
        const u = dx <= 0 ? dx : dy <= 0 ? -dy : Math.round((Math.atan2(dx, dy) * repeats * 64) / Math.PI)
        target[i] = pixels[(36 + v) * 32 + (u & 31)]
      } else {
        target[i] = pixels[(48 + (y & 31)) * 32 + (x & 31)]
        if (v < -36) {
          map.data[i * 4] *= 0.7
          map.data[i * 4 + 1] *= 0.76
          map.data[i * 4 + 2] *= 0.85
        }
      }
    }
  }
  c.putImageData(map, 0, 0)
  // The sidelines need to cover any field of view, even with a very large
  // lead. Extend the same turf past the edges without tiling the track.
  const turf = document.createElement('canvas')
  turf.width = turf.height = 32
  turf.getContext('2d')!.drawImage(field, 0, 0, 32, 32, 0, 0, 32, 32)
  const grass = c.createPattern(turf, 'repeat')!
  const gate = sample(tiles, sheet, 640)
  const finish = sample(tiles, sheet, 6940)
  const ribbon = sample(tiles, sheet, 1500)
  const home = trackPoint(0, 0)
  // Repeat the light and dark tiles from the gate across the finish line.
  const post = document.createElement('canvas')
  post.width = 40
  post.height = 182
  const end = post.getContext('2d')!
  end.imageSmoothingEnabled = false
  end.drawImage(finish, 80, 40, 40, 24, 0, 0, 40, 24)
  for (let i = 0; i < 40; i++) {
    const x = i % 2 ? 27 : 23
    end.drawImage(gate, 110, 39, 2, 2, x, 22 + 4 * i, 4, 4)
    end.drawImage(gate, 110, 61, 2, 2, 50 - x, 22 + 4 * i, 4, 4)
  }
  function draw(ctx: CanvasRenderingContext2D, start: boolean, still: boolean) {
    ctx.fillStyle = grass
    const { a, d, e, f } = ctx.getTransform()
    ctx.fillRect(-e / a, -f / d, ctx.canvas.width / a, ctx.canvas.height / d)
    ctx.drawImage(field, -field.width / 2, -field.height / 2)
    if (still) return
    if (start) {
      ctx.drawImage(gate, 98, 32, 39, 192, -20, home.y - 110, 39, 192)
    } else {
      ctx.drawImage(post, -27, home.y - 102)
    }
  }
  return { draw, ribbon }
}
