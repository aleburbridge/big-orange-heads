const base = import.meta.env.BASE_URL + 'race/'

export async function imageAt(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export const raceImage = (file: string) => imageAt(base + file)

// The original sheets use the same eight silk rows for each view. Keep
// the outline, horse and turf colors, and tint the light and dark clothing.
const colors = [[205, 205, 0], undefined, [205, 16, 16], [65, 65, 230]]

function recolor(image: HTMLImageElement, cell: number) {
  const sheet = document.createElement('canvas')
  sheet.width = image.width
  sheet.height = image.height
  const ctx = sheet.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height)
  const data = pixels.data
  const row = cell * sheet.width * 4
  for (let start = 0; start < data.length; start += row * 8) {
    // Use the yellow silk from row five for #1, preserving the #1 numeral.
    if (cell !== 16) data.copyWithin(start, start + 4 * row, start + 5 * row)
    for (const [index, color] of colors.entries()) {
      if (!color) continue
      const offset = start + index * row
      for (let i = offset; i < offset + row; i += 4) {
        const gray = data[i]
        if (!data[i + 3] || gray !== data[i + 1] || gray !== data[i + 2]) continue
        if (gray !== 131 && gray !== 230 && gray !== 238) continue
        const shade = cell === 16 ? 1 : gray === 131 ? 0.65 : 1.1
        for (let channel = 0; channel < 3; channel++) data[i + channel] = color[channel] * shade
      }
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return sheet
}

let discs: Promise<HTMLCanvasElement> | undefined
export function numberDiscs() {
  return (discs ??= raceImage('numbers.png').then((image) => recolor(image, 16)))
}

export function trackRunners() {
  return raceImage('field.png').then((image) => recolor(image, 48))
}

// The phone uses CSS sprite strips for the cards, results and Ready icon.
let phoneArt: Promise<string[]> | undefined
export function applySilks(root: HTMLElement | null) {
  if (!root) return
  phoneArt ??= Promise.all([
    numberDiscs().then((sheet) => sheet.toDataURL()),
    raceImage('runners.png').then((image) => recolor(image, 32).toDataURL()),
  ])
  void phoneArt
    .then(([numbers, runners]) => {
      root.style.setProperty('--race-numbers', 'url(' + numbers + ')')
      root.style.setProperty('--race-runners', 'url(' + runners + ')')
    })
    .catch(() => {})
}
