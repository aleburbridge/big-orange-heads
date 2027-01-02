// Start loading immediately. Callers that draw progressively check naturalWidth
// or complete on the returned image without blocking their first frame.
export function preloadImage(url: string) {
  const image = new Image()
  image.src = url
  return image
}

export async function decodeImage(url: string) {
  const image = preloadImage(url)
  await image.decode()
  return image
}

// Each owner decides how long to keep its sprites and whether to redraw when
// the last request settles. A failed sprite must never hold up the next frame.
export function spriteBatch({ onReady, dropFailed }: { onReady?: () => void; dropFailed?: boolean } = {}) {
  const images = new Map<string, HTMLImageElement>()
  let pending = 0
  function load(url: string, key = url) {
    const cached = images.get(key)
    if (cached) return cached
    const image = new Image()
    images.set(key, image)
    pending++
    function finish() {
      image.onload = image.onerror = null
      if (--pending === 0) onReady?.()
    }
    image.onload = finish
    image.onerror = () => {
      if (dropFailed) images.delete(key)
      finish()
    }
    image.src = url
    return image
  }
  function clear() {
    for (const image of images.values()) image.onload = image.onerror = null
    images.clear()
    pending = 0
  }
  return {
    load,
    clear,
    ready: () => pending === 0,
    get: (key: string) => images.get(key),
    get size() {
      return images.size
    },
  }
}
