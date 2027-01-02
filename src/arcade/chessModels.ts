import { decodeImage } from '../imageAssets'

// Each board requests only the pieces it actually uses. Keep the font symbol
// until decoding finishes, including when the browser can't load a strip.
const models = new Map<string, Promise<string | undefined>>()

export function chessModel(code: string, rotating: boolean) {
  const color = code === code.toUpperCase() ? 'white' : 'black'
  const key = color + '-' + code.toLowerCase() + (rotating ? '' : '-still')
  const cached = models.get(key)
  if (cached) return cached
  const loaded = decodeImage(import.meta.env.BASE_URL + 'assets/sprites/art/chess/' + key + '.webp').then(
    (image) => 'url("' + image.src + '")',
    () => undefined,
  )
  models.set(key, loaded)
  return loaded
}
