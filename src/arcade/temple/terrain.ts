import { surface, type Bitmap } from './worldTextures'

// ImageData stores RGBA bytes. On little-endian phones and desktops the
// packed words are 0xAABBGGRR. Blend red and blue together using the spare
// byte between them. Weight is an integer from 0 to 256.
const fog = 0xff2e4881
function mix(a: number, b: number, weight: number) {
  const rb = a & 0xff00ff
  const g = a & 0xff00
  return (
    0xff000000 |
    ((rb + ((((b & 0xff00ff) - rb) * weight) >> 8)) & 0xff00ff) |
    ((g + ((((b & 0xff00) - g) * weight) >> 8)) & 0xff00)
  )
}

// Sample at pixel centers in the low-resolution world. An entire view
// shares this buffer across its columns, slabs, fence posts and lava rows.
export function terrain(width: number, height: number) {
  const image = new ImageData(width, height)
  const data = new Uint32Array(image.data.buffer)
  function column(source: Bitmap, u: number, x: number, y: number, h: number) {
    const src = source.data
    const begin = Math.max(0, Math.round(y))
    const end = Math.min(height, Math.round(y + h))
    const delta = source.height / h
    let v = (begin + 0.5 - y) * delta
    const col = Math.min(source.width - 1, Math.round(u))
    for (let row = begin; row < end; row++, v += delta) {
      const i = row * width + x
      data[i] = data[i + 1] = src[(v | 0) * source.width + col]
    }
  }
  function span(
    source: Bitmap,
    u: number,
    v: number,
    du: number,
    x: number,
    y: number,
    w: number,
    alpha = 256,
  ) {
    const src = source.data
    const offset = v * source.width
    const begin = Math.max(0, Math.round(x))
    const end = Math.min(width, Math.round(x + w))
    u += (begin + 0.5 - x) * du
    const base = y * width
    if (alpha === 256) {
      for (let j = begin; j < end; j++, u += du) data[base + j] = src[offset + (u | 0)]
    } else {
      for (let j = begin; j < end; j++, u += du)
        data[base + j] = mix(data[base + j], src[offset + (u | 0)], alpha)
    }
  }
  function rect(
    source: Bitmap,
    u: number,
    v: number,
    sw: number,
    sh: number,
    x: number,
    y: number,
    w: number,
    h: number,
    dark = false,
  ) {
    const src = source.data
    const x0 = Math.max(0, Math.round(x)),
      x1 = Math.min(width, Math.round(x + w * Math.min(1, (source.width - u) / sw)))
    const y0 = Math.max(0, Math.round(y)),
      y1 = Math.min(height, Math.round(y + h))
    const du = sw / w,
      dv = sh / h
    const start = u + (x0 + 0.5 - x) * du
    for (let i = y0; i < y1; i++) {
      const row = ((v + (i + 0.5 - y) * dv) | 0) * source.width
      let s = start
      for (let j = x0; j < x1; j++, s += du) {
        const color = src[row + (s | 0)]
        data[i * width + j] = dark ? mix(color, 0x22161c, 69) : color
      }
    }
  }
  // Untextured faces of the projecting stone ledges.
  function side(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number) {
    const left = Math.max(0, Math.round(Math.min(x0, x1)))
    const right = Math.min(width, Math.round(Math.max(x0, x1)))
    for (let x = left; x < right; x++) {
      const t = (x + 0.5 - x0) / (x1 - x0)
      const y = y0 + (y1 - y0) * t
      const bottom = Math.min(height, Math.round(y + h0 + (h1 - h0) * t))
      for (let i = Math.max(0, Math.round(y)); i < bottom; i++) data[i * width + x] = 0xff26304b
    }
  }
  function shade(centre: number, dx: number) {
    for (let x = 0; x < width; x++) {
      const t = (x + 0.5 - centre) / dx
      if (t <= 0 || t >= 1) continue
      const weight = Math.round(
        t < 0.19
          ? 256
          : t < 0.42
            ? 256 - ((t - 0.19) * 149) / 0.23
            : t < 0.7
              ? 107 - ((t - 0.42) * 71) / 0.28
              : (36 * (1 - t)) / 0.3,
      )
      for (let j = x; j < data.length; j += width) data[j] = mix(data[j], fog, weight)
    }
  }
  function top(a: number, b: number, aw: number, bw: number, ay: number, by: number, dark: boolean) {
    const y0 = Math.max(0, Math.round(by)),
      y1 = Math.min(height, Math.round(ay))
    for (let i = y0; i < y1; i++) {
      const t = (i + 0.5 - by) / (ay - by)
      const x = b + (a - b) * t
      const left = Math.max(0, Math.round(x)),
        right = Math.min(width, Math.round(x + bw + (aw - bw) * t))
      if (right > left) data.fill(dark ? 0xff63666e : 0xff7c8795, i * width + left, i * width + right)
    }
  }
  function line(x: number, y: number, w: number, h: number) {
    const x0 = Math.max(0, Math.round(x)),
      x1 = Math.min(width, Math.round(x + w))
    const y0 = Math.max(0, Math.round(y)),
      y1 = Math.min(height, Math.round(y + h))
    for (let i = y0; i < y1; i++)
      for (let j = i * width + x0; j < i * width + x1; j++) data[j] = mix(data[j], 0xbdd2e4, 102)
  }
  let layer: CanvasRenderingContext2D | undefined
  function overlay(c: CanvasRenderingContext2D, step: number) {
    layer ??= surface(width, height)
    layer.putImageData(image, 0, 0)
    c.drawImage(layer.canvas, 0, 0, width * step, height * step)
  }
  return {
    image,
    data,
    overlay,
    clear: (transparent = false) => data.fill(transparent ? 0 : fog),
    column,
    span,
    rect,
    side,
    shade,
    top,
    line,
  }
}
