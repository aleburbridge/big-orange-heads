import { useEffect, useRef } from 'react'
import { props } from './genie/props'
import { defaultMask, type Mask } from './genie/selection'
import type { Facet } from './genie/mask'
import { loadMask, paint, paintProp, type Prop } from './genie/render'
import './genieFace.css'

export function GenieArt({ part, mask = defaultMask }: { part: Prop | 'face'; mask?: Mask }) {
  const { width, height } = part === 'face' ? { width: 900, height: 1060 } : props[part]
  const canvas = useRef<HTMLCanvasElement>(null)
  const finish = new URLSearchParams(location.search).get('genie') === 'amber' ? 'amber' : 'opal'
  useEffect(() => {
    const element = canvas.current!
    const ctx = element.getContext('2d')!
    // Keep the small props cheap on phones and leave a little headroom for tilt.
    const interval = 1000 / (part === 'face' ? 20 : 12)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = -Infinity
    let model: Facet[] | undefined
    const start = performance.now()
    function render(time: number) {
      if (part === 'face') paint(ctx, finish, time, true, model, mask)
      else paintProp(ctx, finish, time, part)
    }
    function draw(now: number) {
      if (now - last >= interval - 1) {
        render((now - start) / 1000)
        last = now
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (reduced.matches) render(0)
      else if (!document.hidden) draw(performance.now())
    }
    const observer = new ResizeObserver(() => {
      const scale = Math.min(1, Math.max(0.25, (element.clientWidth * 2) / width))
      if (element.width === Math.round(width * scale)) return
      element.width = Math.round(width * scale)
      element.height = Math.round(height * scale)
      render(reduced.matches ? 0 : (performance.now() - start) / 1000)
    })
    let disposed = false
    function startDrawing() {
      reduced.addEventListener('change', sync)
      document.addEventListener('visibilitychange', sync)
      observer.observe(element)
      sync()
    }
    if (part === 'face' && mask !== defaultMask) {
      ctx.clearRect(0, 0, element.width, element.height)
      void loadMask(mask)
        .then((mesh) => {
          if (disposed) return
          model = mesh
          startDrawing()
        })
        .catch(() => {
          if (!disposed) startDrawing()
        })
    } else startDrawing()

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [finish, part, width, height, mask])
  return (
    <canvas
      ref={canvas}
      className={'genie-' + part}
      data-mask={part === 'face' ? mask : undefined}
      width={width}
      height={height}
    />
  )
}
