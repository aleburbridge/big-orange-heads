import { preloadImage } from '../../imageAssets'

// First cell and frame count, in row order. See art-source/temple/cat.md.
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
// Two match ticks per cell. The cat loses its footing, rolls onto its
// back, kicks and scrambles upright. Falls use the opening of the same take.
const stumble = [3, 19, 22, 38, 40, 42, 44, 46, 47, 48, 49, 48, 47, 45, 44, 43, 42, 39, 24, 23, 4]
let tinted: CanvasRenderingContext2D | undefined
let lastHurt = -1

function hurtFrame(source: HTMLImageElement, phase: number) {
  const index = Math.min(stumble.length - 1, Math.floor(Math.max(0, phase) * stumble.length))
  if (tinted && lastHurt === index) return tinted.canvas
  const frame = stumble[index]
  if (!tinted) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = cell
    tinted = canvas.getContext('2d')!
  }
  const c = tinted
  c.globalCompositeOperation = 'copy'
  c.globalAlpha = 1
  c.drawImage(source, (frame % 8) * cell, Math.floor(frame / 8) * cell, cell, cell, 0, 0, cell, cell)
  // Keep the tint on the fur and let it wear off as the paws find the ground.
  c.globalCompositeOperation = 'source-atop'
  c.globalAlpha = 0.58 * Math.min(1, (stumble.length - 1 - index) / 10)
  c.fillStyle = '#ff0c0c'
  c.fillRect(0, 0, cell, cell)
  lastHurt = index
  return c.canvas
}

let sheet: HTMLImageElement | undefined

export function loadCat() {
  if (sheet || typeof Image === 'undefined') return
  sheet = preloadImage(import.meta.env.BASE_URL + 'assets/sprites/temple/cat-poses.webp')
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
    ctx.drawImage(hurtFrame(sheet, phase), left, top, size, size)
  } else {
    const [first, count] = poses[pose]
    const frame = first + Math.max(0, Math.min(count - 1, Math.floor(phase * count)))
    ctx.drawImage(sheet, (frame % 8) * cell, Math.floor(frame / 8) * cell, cell, cell, left, top, size, size)
  }
  return true
}
