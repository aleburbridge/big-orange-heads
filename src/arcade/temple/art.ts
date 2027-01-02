// Bundle only the supplied textures used by the race. Inlining avoids dozens
// of tiny requests when all phones enter play at once.
const files = import.meta.glob<string>('../../../assets/temple/26.2/textures/**/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
})
const images = new Map<string, HTMLImageElement>()
let pending = 0

export function loadArt() {
  if (images.size) return
  for (const [path, url] of Object.entries(files)) {
    const key = path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))
    const image = new Image()
    pending++
    image.onload = () => pending--
    image.onerror = () => {
      images.delete(key)
      pending--
    }
    images.set(key, image)
    image.src = url
  }
}

export const ready = () => pending === 0

let missing: HTMLCanvasElement | undefined
export function texture(key: string) {
  if (images.has(key)) return images.get(key)!
  // Preserve the silhouette of an obstacle even if its image fails to decode.
  if (!missing) {
    missing = document.createElement('canvas')
    missing.width = missing.height = 64
    const c = missing.getContext('2d')!
    c.fillStyle = '#b48a63'
    c.fillRect(0, 0, 64, 64)
  }
  return missing
}

// The orb sheet contains grayscale light values and red highlights. Cache
// the green-to-yellow tints once, preserving the original alpha and shading.
let orbs: HTMLCanvasElement | undefined
export function orbSheet() {
  if (orbs) return orbs
  orbs = document.createElement('canvas')
  orbs.width = 16 * 12
  orbs.height = 16
  const c = orbs.getContext('2d')!
  for (let i = 0; i < 12; i++) {
    c.drawImage(texture('experience_orb'), 16, 0, 16, 16, i * 16, 0, 16, 16)
  }
  const pixels = c.getImageData(0, 0, orbs.width, 16)
  const data = pixels.data
  for (let i = 0; i < data.length; i += 4) {
    const phase = Math.floor(((i / 4) % orbs.width) / 16)
    const tint = (1 + Math.sin((Math.PI * phase) / 6)) / 2
    data[i] *= 0.12 + 0.88 * tint
    data[i + 2] *= 0.1
  }
  c.putImageData(pixels, 0, 0)
  return orbs
}

// Feather the supplied hard-edged shadow once, in texture space. The
// warning stays soft even on small canvases and browsers without blur().
let shadow: HTMLCanvasElement | undefined
export function anvilShadow() {
  if (shadow) return shadow
  shadow = document.createElement('canvas')
  shadow.width = shadow.height = 96
  const c = shadow.getContext('2d')!
  c.drawImage(texture('shadow'), 0, 0, 96, 96)
  const edge = c.createRadialGradient(48, 48, 0, 48, 48, 47)
  edge.addColorStop(0, '#000')
  edge.addColorStop(0.38, '#000000e8')
  edge.addColorStop(0.63, '#00000094')
  edge.addColorStop(0.85, '#00000021')
  edge.addColorStop(1, '#00000000')
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = edge
  c.fillRect(0, 0, 96, 96)
  return shadow
}

let contact: HTMLCanvasElement | undefined
export function runnerShadow() {
  if (contact) return contact
  contact = document.createElement('canvas')
  contact.width = contact.height = 216
  const c = contact.getContext('2d')!
  const shade = c.createRadialGradient(108, 108, 18, 108, 108, 108)
  shade.addColorStop(0, '#180f19aa')
  shade.addColorStop(0.6, '#20152166')
  shade.addColorStop(1, '#21142000')
  c.fillStyle = shade
  c.fillRect(0, 0, 216, 216)
  return contact
}
