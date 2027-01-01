// Size a 16:9 bitmap to the visible field. Leave CSS geometry, world coordinates
// and touch targets alone. Keep small sprites legible even on a narrow preview.
export function fitField(
  canvas: HTMLCanvasElement,
  nativeWidth: number,
  box: Pick<DOMRect, 'width' | 'height'>,
) {
  if (!box.width || !box.height) return false
  const density = canvas.ownerDocument.defaultView!.devicePixelRatio
  const fit = Math.ceil(Math.min(box.width / 16, box.height / 9) * density)
  const unit = Math.min(nativeWidth / 16, Math.max(640 / 16, fit))
  if (canvas.width === 16 * unit && canvas.height === 9 * unit) return false
  canvas.width = 16 * unit
  canvas.height = 9 * unit
  const scale = canvas.width / nativeWidth
  canvas.getContext('2d')!.setTransform(scale, 0, 0, scale, 0, 0)
  return true
}

// ResizeObserver fires before paint. Draw again even if play is currently paused.
export function watchField(layers: HTMLCanvasElement[], nativeWidth: number, redraw: () => void) {
  const observer = new ResizeObserver(([entry]) => {
    if (!fitField(layers[0], nativeWidth, entry.contentRect)) return
    for (const layer of layers.slice(1)) fitField(layer, nativeWidth, entry.contentRect)
    redraw()
  })
  observer.observe(layers[0])
  return () => observer.disconnect()
}
