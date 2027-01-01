// Baked from the supplied GLB by scripts/print-jake.mjs in row order.
// The two dodges each span a nine-tick lane change.
const poses = {
  run: [0, 8],
  left: [8, 3],
  right: [11, 3],
  jump: [14, 16],
  roll: [30, 13],
  hurt: [43, 14],
  fall: [57, 10],
  land: [67, 3],
  enter: [70, 36],
  fish: [106, 38],
} as const
const cell = 240
let sheet: HTMLImageElement | undefined

export function loadJake() {
  if (sheet || typeof Image === 'undefined') return
  sheet = new Image()
  sheet.src = import.meta.env.BASE_URL + 'temple/jake.webp'
}

export function drawJake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  pose: keyof typeof poses,
  phase: number,
) {
  if (!sheet) loadJake()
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
