// First cell and frame count, in row order. See assets/temple/cat.md.
const poses = {
  run: [0, 9],
  left: [9, 9],
  right: [18, 9],
  jump: [27, 11],
  roll: [38, 12],
  fall: [50, 8],
  fish: [58, 6],
} as const
export type CatPose = keyof typeof poses | 'hurt'

const cell = 272
let hurt: HTMLCanvasElement | undefined

let sheet: HTMLImageElement | undefined

export function loadCat() {
  if (sheet || typeof Image === 'undefined') return
  sheet = new Image()
  sheet.src = import.meta.env.BASE_URL + 'temple/cat-poses.webp'
}

/** Anchor at the paws. The caller owns motion, including looping or holding a pose at phase 1. */
export function drawCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  pose: CatPose,
  phase: number,
) {
  if (!sheet) loadCat()
  if (!sheet?.complete || !sheet.naturalWidth) return false
  const scale = height / 248
  const size = cell * scale
  const left = x - size / 2
  const top = y - 259 * scale
  if (pose === 'hurt') {
    // Tint only the opaque pixels of a planted run frame, once for all seats.
    if (!hurt) {
      hurt = document.createElement('canvas')
      hurt.width = hurt.height = cell
      const c = hurt.getContext('2d')!
      c.drawImage(sheet, 3 * cell, 0, cell, cell, 0, 0, cell, cell)
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = 'rgba(255, 12, 12, 0.58)'
      c.fillRect(0, 0, cell, cell)
    }
    ctx.drawImage(hurt, left, top, size, size)
  } else {
    const [first, count] = poses[pose]
    const frame = first + Math.max(0, Math.min(count - 1, Math.floor(phase * count)))
    ctx.drawImage(sheet, (frame % 8) * cell, Math.floor(frame / 8) * cell, cell, cell, left, top, size, size)
  }
  return true
}
