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

  // Rasterize DotGothic16 at the original resolution before scaling up.
  const text = document.createElement('canvas')
  text.width = 256
  text.height = 224
  const ink = text.getContext('2d')!
  const gold = '#ffff63'
  function label(value: string, x: number, y: number, width: number, color = '#fff', size = 16) {
    ink.font = size + 'px "Race Gothic", monospace'
    ink.letterSpacing = '1px'
    ink.fillStyle = color
    ink.textBaseline = 'middle'
    ink.fillText(value, x, y, width)
  }
  times.forEach((ms, row) => {
    const y = 31 + row * 16
    const t = Math.round(ms / 100)
    if (row) label(row === 1 ? '3/4' : '1/2', 187, y + 8, 22, '#ddd', 12)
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
    digit(Math.floor(t / 600), 212, y)
    digit(Math.floor(t / 100) % 6, 222, y)
    digit(Math.floor(t / 10) % 10, 230, y)
    digit(t % 10, 240, y)
  })
  label('優勝', 62, 71, 30, gold)
  label(order[0].genie ? 'GENIE WINS!' : 'HUMANS WIN!', 94, 71, 92, gold)
  const header = order.length <= 5
  if (header) {
    label('着順', 9, 119, 32)
    label('馬名', 61, 119, 34)
    label('騎手', 154, 119, 34)
    label('歩数', 212, 119, 32)
  }
  const top = header ? 130 : 113
  const height = Math.min(18, Math.floor((207 - top) / order.length))
  const size = Math.min(height, 16)
  let rank = 1
  order.forEach(({ i, genie, name, distance }, j) => {
    if (j && distance !== order[j - 1].distance) rank = j + 1
    const y = top + j * height
    const mid = y + Math.round(height / 2)
    const color = j === 0 ? gold : '#fff'
    label(String(rank), 15, mid, 10, color, size)
    ctx.drawImage(discs, 0, i * 16, 16, 16, 26, mid - Math.floor(size / 2), size, size)
    label(genie ? 'エポナ' : mounts[i], 45, mid, 94, color, size)
    label(name, 146, mid, 64, color, size)
    ink.textAlign = 'right'
    label(String(distance), 242, mid, 28, color, size)
    ink.textAlign = 'left'
  })
  const pixels = ink.getImageData(0, 0, 256, 224)
  for (let k = 3; k < pixels.data.length; k += 4) pixels.data[k] = (pixels.data[k] - 94) * 2.2
  ink.putImageData(pixels, 0, 0)
  ctx.drawImage(text, 0, 0)
}
