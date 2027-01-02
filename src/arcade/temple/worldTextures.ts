import still from '../../../assets/temple/26.2/textures/block/lava_still.png.mcmeta?raw'
import flow from '../../../assets/temple/26.2/textures/block/lava_flow.png.mcmeta?raw'
import { texture } from './art'

export const texels = 16
const t = texels

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

// Sample each texture once at startup. The pixel copies are all that
// survives for opaque surfaces, so the source canvases can be collected.
function bitmap(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const image = canvas.getContext('2d')!.getImageData(0, 0, width, height)
  return { width, height, data: new Uint32Array(image.data.buffer) }
}
export type Bitmap = ReturnType<typeof bitmap>

// Tile only when the source animation changes. All panels sample the same
// frame at a given match time, including after a pause.
function animatedLava(name: string, metadata: string) {
  const { frametime, frames } = JSON.parse(metadata).animation as { frametime: number; frames?: number[] }
  const sheet = texture(name)
  const size = sheet.width
  return {
    sheet,
    size,
    frameAt(time: number) {
      const index = Math.floor((time * 20) / frametime)
      // The missing-texture fallback may have fewer rows than the real sheet.
      return (frames ? frames[index % frames.length] : index) % (sheet.height / size)
    },
  }
}

function streamTexture(across = false) {
  const { sheet, size, frameAt } = animatedLava('lava_flow', flow)
  const tile = surface(size, size)
  // Turn the flow once around the lip, keeping the same phase on both sides.
  if (across) {
    tile.translate(0, size)
    tile.rotate(-Math.PI / 2)
  }
  const tiled = surface(256, 192)
  let last = -1
  return (time: number) => {
    const frame = frameAt(time)
    if (frame !== last) {
      last = frame
      tile.drawImage(sheet, 0, frame * size, size, size, 0, 0, size, size)
      tile.save()
      tile.globalCompositeOperation = 'lighter'
      tile.globalAlpha = 0.24
      tile.drawImage(sheet, 0, frame * size, size, size, 0, 0, size, size)
      tile.restore()
      tiled.fillStyle = tiled.createPattern(tile.canvas, 'repeat')!
      tiled.fillRect(0, 0, 256, 192)
    }
    return tiled.canvas
  }
}

// Only repeat across the river. The renderer wraps the vertical coordinate
// once per scanline, keeping just one tile's worth of rows in memory.
function riverPixels() {
  const { sheet, size, frameAt } = animatedLava('lava_still', still)
  const source = surface(size, sheet.height)
  source.drawImage(sheet, 0, 0)
  const { data } = bitmap(source.canvas)
  const width = 256
  const tile = { width, height: size, data: new Uint32Array(size * width) }
  let last = -1
  return (time: number) => {
    const frame = frameAt(time)
    if (last !== frame) {
      last = frame
      for (let y = 0; y < size; y++) {
        const start = (frame * size + y) * size
        const row = data.subarray(start, start + size)
        for (let x = 0; x < width; x += size) tile.data.set(row, y * width + x)
      }
    }
    return tile
  }
}

export function materials() {
  // Fixed, local sequence. Loading an extra viewport never consumes a game draw.
  let seed = 237
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  function stone(deck: boolean) {
    const c = surface(8 * t, 16 * t)
    for (let y = 0; y < c.canvas.height; y += t) {
      for (let x = 0; x < c.canvas.width; x += t) {
        const n = noise()
        const key = n < 0.19 ? 'mossy_stone_bricks' : n < 0.33 ? 'cracked_stone_bricks' : 'stone_bricks'
        c.drawImage(texture(key), x, y)
      }
    }
    c.fillStyle = deck ? '#ffe3b32c' : '#411a074d'
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    return c.canvas
  }

  const deck = stone(true)
  const brick = stone(false)
  const wall = surface(16 * t, 22 * t)
  const end = surface(16 * t, 12 * t)
  for (const c of [wall, end]) {
    const side = c === wall
    c.drawImage(brick, 0, 0)
    c.drawImage(brick, brick.width, 0)
    for (let i = 0; i < 110; i++) {
      const x = Math.floor(noise() * 16) * t
      const y = Math.floor(noise() * 12) * t
      c.fillStyle = noise() > 0.5 ? '#21110830' : '#ebbd6c1a'
      c.fillRect(x, y, t, t)
    }
    // Recessed square frieze, continuous around the chamber.
    for (let x = 0; x < c.canvas.width; x += t) {
      const y = (side ? 7 : 8) * t
      c.drawImage(texture('chiseled_stone_bricks'), x, y)
    }
    if (side) {
      // The brickwork breaks up into jagged, lava-lit rock below the firing ports.
      for (let x = 0; x < c.canvas.width; x += t) {
        for (let y = (13 + Math.floor(noise() * 2)) * t; y < c.canvas.height; y += t) {
          const light = noise() * 0.5
          c.fillStyle = '#482823'
          c.fillRect(x, y, t, t)
          c.fillStyle = 'rgba(227,134,71,' + light + ')'
          c.fillRect(x, y, t, t - 1)
          for (let n = 0; n < 48; n++) {
            c.fillStyle = noise() > 0.5 ? '#ffc97419' : '#1e0b061a'
            c.fillRect(x + Math.floor(noise() * 11) * 2, y + Math.floor(noise() * 11) * 2, 2, 2)
          }
        }
      }
    }
    const shade = c.createLinearGradient(0, 0, 0, c.canvas.height)
    shade.addColorStop(0, '#21100cf0')
    shade.addColorStop(side ? 0.45 : 0.85, side ? '#31170d60' : '#ecaf7044')
    shade.addColorStop(1, side ? '#ff640130' : '#3718097d')
    c.fillStyle = shade
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  }

  const bloom = surface(128, 128)
  const light = bloom.createRadialGradient(64, 64, 0, 64, 64, 64)
  light.addColorStop(0, '#ffeca7')
  light.addColorStop(0.15, '#ffb154aa')
  light.addColorStop(0.4, '#ff913747')
  light.addColorStop(1, '#ff952600')
  bloom.fillStyle = light
  bloom.fillRect(0, 0, 128, 128)
  const shadow = surface(80, 80)
  const penumbra = shadow.createRadialGradient(40, 40, 0, 40, 40, 40)
  penumbra.addColorStop(0, '#171831bc')
  penumbra.addColorStop(0.5, '#1617356b')
  penumbra.addColorStop(1, '#120f2500')
  shadow.globalAlpha = 0.2
  shadow.fillStyle = penumbra
  shadow.fillRect(0, 0, 80, 80)
  return {
    deck: bitmap(deck),
    brick: bitmap(brick),
    wall: bitmap(wall.canvas),
    end: end.canvas,
    river: riverPixels(),
    stream: streamTexture(true),
    fall: streamTexture(),
    bloom: bloom.canvas,
    shadow: shadow.canvas,
  }
}
