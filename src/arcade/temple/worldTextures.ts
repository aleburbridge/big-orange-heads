// The clip shows two courses of masonry per cube. Paint the materials once,
// at a coarser pitch than the screen, so magnification softens the texels.
export const texels = 24
const t = texels

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

export function materials() {
  // Fixed, local sequence. Loading an extra viewport never consumes a game draw.
  let seed = 237
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  function stone(r: number, g: number, b: number, slabs = false) {
    const c = surface(8 * t, 16 * t)
    const pixels = c.createImageData(c.canvas.width, c.canvas.height)
    for (let y = 0; y < pixels.height; y += t) {
      for (let x = 0; x < pixels.width; x += t) {
        const slab = slabs && noise() < 0.13
        const cracked = !slab && noise() < 0.16
        const moss = !slab && noise() < 0.36
        const tone = [noise(), noise(), noise()].map((n) => n * 28 - 14)
        let crack = noise() * t
        let stem = noise() * t
        const centre = noise() * t
        for (let v = 0; v < t; v++) {
          if (!(v % 3)) {
            crack += noise() * 6 - 3
            stem += noise() * 7 - 3
          }
          for (let u = 0; u < t; u++) {
            const h = slab ? t : t / 2
            const dx = v < h ? u : (u + t / 2) % t
            const dy = v % h
            const hi = Math.min(dx, dy)
            const lo = Math.min(t - 1 - dx, h - 1 - dy)
            const bevel = lo === 0 ? -54 : hi === 0 ? (slab ? 54 : 22) : lo === 1 ? -20 : hi === 1 ? 10 : 0
            const split = cracked && Math.abs(crack - u) < 1.4
            const green = moss && Math.abs(stem - u) + Math.abs(v - centre) * 0.36 < 3 + noise() * 10
            const value =
              bevel +
              (noise() - 0.5) * (green ? 38 : 20) -
              dy * 0.7 +
              (split ? -28 : 0) +
              tone[v < h ? 0 : u < t / 2 ? 1 : 2] +
              (noise() < 0.018 ? 29 : 0)
            const i = 4 * ((y + v) * pixels.width + x + u)
            pixels.data[i] = r + value - (green ? 26 : 0)
            pixels.data[i + 1] = g + value - (green ? 3 : 0)
            pixels.data[i + 2] = b + value - (green ? 74 : 0)
            pixels.data[i + 3] = 255
          }
        }
      }
    }
    c.putImageData(pixels, 0, 0)
    return c.canvas
  }

  const deck = stone(161, 151, 139, true)
  const brick = stone(124, 94, 79)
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
      for (let n = 0; n < 3; n++) {
        const inset = n * 4
        const size = t - inset * 2
        c.fillStyle = '#513528'
        c.fillRect(x + inset, y + inset, size, size)
        c.fillStyle = '#a08269'
        c.fillRect(x + inset, y + inset, size - 1, size - 1)
        c.fillStyle = n === 2 ? '#44281c' : '#785845'
        c.fillRect(x + inset + 1, y + inset + 1, size - 3, size - 3)
      }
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

  const lava = surface(256, 192)
  const river = lava.createImageData(lava.canvas.width, lava.canvas.height)
  for (let i = 0; i < river.data.length; i += 4) {
    const v = noise() ** 2.75
    river.data[i] = 255
    river.data[i + 1] = 78 + v * 192
    river.data[i + 2] = 5 + v * 155
    river.data[i + 3] = 255
  }
  lava.putImageData(river, 0, 0)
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
  shadow.fillStyle = penumbra
  shadow.fillRect(0, 0, 80, 80)
  return {
    deck,
    brick,
    wall: wall.canvas,
    end: end.canvas,
    lava: lava.canvas,
    bloom: bloom.canvas,
    shadow: shadow.canvas,
  }
}
