// Baked from the supplied GLB by scripts/print-pikachu.mjs in row order.
// The three headings sample the same run cycle so switching lanes keeps pace.
const poses = {
  run: [0, 8],
  left: [8, 8],
  right: [16, 8],
  jump: [24, 16],
  roll: [40, 13],
  hurt: [53, 14],
  fall: [67, 4],
  land: [71, 3],
  enter: [74, 34],
  fish: [108, 36],
} as const
const cell = 240
let sheet: HTMLImageElement | undefined

export function loadPikachu() {
  if (sheet || typeof Image === 'undefined') return
  sheet = new Image()
  sheet.src = import.meta.env.BASE_URL + 'temple/pikachu.webp'
}

export function drawPikachu(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  pose: keyof typeof poses,
  phase: number,
) {
  if (!sheet) loadPikachu()
  if (!sheet?.complete || !sheet.naturalWidth) return false
  const [first, count] = poses[pose]
  const frame = first + Math.max(0, Math.min(count - 1, Math.floor(phase * count)))
  const size = height * 1.24
  ctx.drawImage(
    sheet,
    (frame % 12) * cell,
    Math.floor(frame / 12) * cell,
    cell,
    cell,
    x - size / 2,
    y - size * 0.875,
    size,
    size,
  )
  return true
}
