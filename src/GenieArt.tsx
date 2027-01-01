import { useEffect, useLayoutEffect, useRef } from 'react'
import { paintPlume, smokePalette } from './genie/smoke'
import { props } from './genie/props'
import { defaultMask, genieFinish, type Mask, type Mood } from './genie/selection'
import type { Facet } from './genie/mask'
import { loadMask, paint, paintProp, type Look, type Prop } from './genie/render'
import { genieFrame, spinAngle, stepGenieMotion } from './genie/timing'
import './genieFace.css'

export function GenieArt({
  part,
  mask = defaultMask,
  mood = 'preview',
  followMouse = false,
  spin,
}: {
  part: Prop | 'face' | 'smoke'
  mask?: Mask
  mood?: Mood
  followMouse?: boolean
  spin?: number
}) {
  const { width, height } =
    part === 'face'
      ? { width: 900, height: 1060 }
      : part === 'smoke'
        ? { width: 600, height: 600 }
        : props[part]
  const canvas = useRef<HTMLCanvasElement>(null)
  const spinStart = useRef(-Infinity)
  useLayoutEffect(() => {
    if (spin && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spinStart.current = genieFrame(performance.now())
    }
  }, [spin])
  const finish = genieFinish()
  const smoke = part === 'smoke' ? smokePalette(mask, finish) : undefined
  // Keep the target through mask changes when a player waves in the lobby.
  const target = useRef<Look>({ x: 0, y: 0 })
  useEffect(() => {
    if (!followMouse) return
    const element = canvas.current!
    const events = new AbortController()
    const options = { signal: events.signal }
    function center() {
      target.current = { x: 0, y: 0 }
    }
    function track(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return
      const { left, top, width, height } = element.getBoundingClientRect()
      if (!width || !height) return
      target.current = {
        x: Math.tanh((event.clientX - left - width / 2) / width),
        y: Math.tanh((top + height / 2 - event.clientY) / (height * 0.72)),
      }
    }
    window.addEventListener('pointermove', track, options)
    document.documentElement.addEventListener('pointerleave', center, options)
    window.addEventListener('blur', center, options)
    return () => events.abort()
  }, [followMouse])

  useEffect(() => {
    const element = canvas.current!
    const ctx = element.getContext('2d')!
    // Paint the lamp once at full resolution. The rising smoke has its own canvas.
    if (part === 'lamp') return paintProp(ctx, finish, 0, part)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let disposed = false
    let frame = 0
    let last = -Infinity
    let model: Facet[] | undefined
    const start = genieFrame(performance.now())
    const look = { x: 0, y: 0 }
    let previous = 0
    function render(time: number) {
      if (part === 'smoke') return paintPlume(ctx, time, smoke)
      if (part !== 'face') return paintProp(ctx, finish, time, part, mask)
      if (followMouse) {
        // Ease toward the cursor at the same rate on fast and slow displays.
        const amount = 1 - Math.exp(-Math.max(0, time - previous) * 16)
        look.x += (target.current.x - look.x) * amount
        look.y += (target.current.y - look.y) * amount
        previous = time
      }
      paint(
        ctx,
        finish,
        time,
        true,
        model,
        mask,
        mood,
        reduced.matches ? 'still' : followMouse ? look : 'auto',
        reduced.matches ? 0 : spinAngle(start + time * 1000 - spinStart.current),
      )
    }
    function draw(now: number) {
      if (disposed || document.hidden) return
      if (reduced.matches) return render(0)
      const tick = genieFrame(now)
      if (tick > last) {
        render(Math.max(0, tick - start) / 1000)
        last = tick
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (reduced.matches) render(0)
      else if (!document.hidden) draw(performance.now())
    }
    const observer = new ResizeObserver(() => {
      const density = part === 'smoke' ? 1 : 2
      const scale = Math.min(1, Math.max(0.25, (element.clientWidth * density) / width))
      if (element.width === Math.round(width * scale)) return
      element.width = Math.round(width * scale)
      element.height = Math.round(height * scale)
      render(reduced.matches ? 0 : (genieFrame(performance.now()) - start) / 1000)
    })
    function startDrawing() {
      reduced.addEventListener('change', sync)
      document.addEventListener('visibilitychange', sync)
      observer.observe(element)
      sync()
    }
    if (part === 'face' && mask !== defaultMask && mask !== 'drama') {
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
  }, [finish, smoke, part, width, height, mask, mood, followMouse])
  return (
    <canvas
      ref={canvas}
      onAnimationStart={stepGenieMotion}
      className={'genie-' + part}
      style={smoke && { color: smoke.glow }}
      data-mood={part === 'face' && mask === 'drama' ? mood : undefined}
      data-mask={part === 'face' ? mask : undefined}
      width={width}
      height={height}
    />
  )
}
