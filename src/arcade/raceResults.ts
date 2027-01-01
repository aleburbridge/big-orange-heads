// Matching race numbers connect the board, the track ribbon and the private card.
type Rider = { i: number; name: string; genie: boolean; distance: number }
const mounts = [
  'サクラダッシュ',
  'ユキノツバサ',
  'シンボリランナー',
  'ゴールドスター',
  'ゴッドナイス',
  'シンボリクラシック',
  'スワローテックス',
  'シママサカズ',
]

// Each of the four lower panels has twelve columns of seven bulbs.
// Each byte describes a column from top to bottom, low bit first.
const bulbs: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126],
  E: [127, 73, 73, 73, 65],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  M: [127, 2, 12, 2, 127],
  N: [127, 4, 8, 16, 127],
  S: [38, 73, 73, 73, 50],
  U: [63, 64, 64, 64, 63],
  '!': [0, 0, 95, 0, 0],
  '#': [20, 127, 20, 127, 20],
}

function winnerLights(
  ctx: CanvasRenderingContext2D,
  winner: Rider,
  digit: (n: number, x: number, y: number) => void,
) {
  ctx.fillStyle = '#cdd500'
  const letters = winner.genie ? 'GENIE!#' : 'HUMANS#'
  for (let i = 0; i < letters.length; i++) {
    const x = 68 + 32 * Math.floor(i / 2) + 12 * (i % 2)
    bulbs[letters[i]].forEach((column, dx) => {
      for (let y = 0; y < 7; y++) if (column & (1 << y)) ctx.fillRect(x + 2 * dx, 64 + 2 * y, 1, 1)
    })
  }
  digit(winner.i + 1, 176, 63)
}

export function drawResults(
  ctx: CanvasRenderingContext2D,
  board: HTMLImageElement,
  discs: HTMLImageElement,
  order: Rider[],
  round: number,
  times: number[],
) {
  ctx.drawImage(board, 0, 0, 256, 224, 0, 0, 256, 224)
  const digit = (n: number, x: number, y: number) => ctx.drawImage(board, 8 * n, 224, 8, 16, x, y, 8, 16)
  // Replace the source race number. The five lamps show horse numbers, not ranks.
  ctx.drawImage(board, 56, 31, 16, 16, 8, 31, 16, 16)
  if (round > 9) digit(Math.floor(round / 10) % 10, 8, 31)
  digit(round % 10, 16, 31)
  order.slice(0, 5).forEach((horse, place) => digit(horse.i + 1, 64 + 32 * place, 31))

  winnerLights(ctx, order[0], digit)

  // Rasterize DotGothic16 at the original resolution before scaling up.
  const text = document.createElement('canvas')
  text.width = 256
  text.height = 224
  const ink = text.getContext('2d')!
  const gold = '#ffff63'
  function label(value: string, x: number, y: number, width: number, color = '#fff', size = 16) {
    ink.font = size + 'px "Race Gothic", monospace'
    ink.letterSpacing = '0.4px'
    ink.fillStyle = color
    ink.textBaseline = 'middle'
    ink.fillText(value, x, y, width)
  }
  times.forEach((ms, row) => {
    const y = 31 + row * 16
    const t = Math.round(ms / 100)
    if (t >= 6000) {
      label(
        Math.floor(t / 600) + ':' + String(Math.floor(t / 10) % 60).padStart(2, '0') + '.' + (t % 10),
        211,
        y + 8,
        38,
        gold,
        12,
      )
      return
    }
    if (!row || t >= 600) digit(Math.floor(t / 600), 212, y)
    digit(Math.floor(t / 100) % 6, 222, y)
    digit(Math.floor(t / 10) % 10, 230, y)
    digit(t % 10, 240, y)
  })
  const header = order.length <= 5
  if (header) {
    label('着順', 9, 119, 32)
    label('馬名', 61, 119, 34)
    label('騎手', 154, 119, 34)
    label('歩数', 212, 119, 32)
  }
  const top = header ? 129 : 111
  const height = Math.min(18, Math.floor((208 - top) / order.length))
  const size = Math.min(height, 16)
  let rank = 1
  order.forEach(({ i, genie, name, distance }, j) => {
    if (j && distance !== order[j - 1].distance) rank = j + 1
    const y = top + j * height
    const mid = y + Math.round(height / 2)
    const color = j === 0 ? gold : '#fff'
    label(String(rank), 16, mid, 10, color, size)
    ctx.drawImage(discs, 0, i * 16, 16, 16, 26, mid - Math.floor(size / 2), size, size)
    label(genie ? 'エポナ' : mounts[i], 42, mid, 108, color, size)
    label(name, 154, mid, 60, color, size)
    ink.textAlign = 'right'
    label(String(distance), 240, mid, 24, color, size)
    ink.textAlign = 'left'
  })
  // Keep fine strokes visible when seven or eight riders share the standings.
  const threshold = size < 16 ? 108 : 156
  const pixels = ink.getImageData(0, 0, 256, 224)
  for (let k = 3; k < pixels.data.length; k += 4) pixels.data[k] = (pixels.data[k] - threshold) * 4
  ink.putImageData(pixels, 0, 0)
  ctx.drawImage(text, 0, 0)
}
