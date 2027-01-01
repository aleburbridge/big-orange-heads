import { useEffect, useRef } from 'react'
import { paintSmoke, smokePalette } from './smoke'
import { defaultMask, genieFinish, type Mask } from './selection'
import { sway } from './spring'
import { genieFrame } from './timing'

// Measure from the cuffs so the palm can follow the next seat, even mid-transition.
export function GenieTrails({ seats, mask = defaultMask }: { seats: number; mask?: Mask }) {
  const palette = smokePalette(mask, genieFinish())
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const hero = canvas.parentElement!
    const ctx = canvas.getContext('2d')!
    const face = hero.querySelector('.genie-face')!
    const cuffs = hero.querySelectorAll('.cuff')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = -Infinity
    function paint(seconds: number) {
      const box = canvas.getBoundingClientRect()
      const bounds = face.getBoundingClientRect()
      const layout = getComputedStyle(canvas).getPropertyValue('--trail-layout').trim()
      const cx = bounds.left + bounds.width / 2 - box.left
      const cy = bounds.top + bounds.height * 0.62 - box.top
      const radius = bounds.width * 0.087 * 0.85
      if (!radius) return
      ctx.clearRect(0, 0, box.width, box.height)
      const wave = sway(seconds, 4)
      cuffs.forEach((cuff, index) => {
        const wrist = cuff.getBoundingClientRect()
        const x = wrist.left - box.left
        const y = wrist.top - box.top
        const side = (index === 0 ? -1 : 1) * (layout === 'stacked' ? -1 : 1)
        const tip = cx + side * bounds.width * 0.1
        const reach = tip - x
        const bend = bounds.width * (0.35 + wave * 0.03)
        const [x1, y1, x2, y2] =
          layout === 'columns' || layout === 'stacked'
            ? [cx + side * bend * 2.3, cy + bend * 0.48, x, cy + bend * 1.9]
            : index === 0
              ? [tip - reach * 0.62, cy + bend * 0.45, x + reach * 0.59, y - bend * 0.15]
              : [tip - reach * 0.42, cy + bend, x + reach * 0.22, y + bend * 1.1]
        paintSmoke(
          ctx,
          [tip, cy, x1, y1, x2, y2, x, y],
          radius,
          seconds,
          index === 0 ? 'point' : 'palm',
          palette,
        )
      })
    }
    function draw(now: number) {
      if (document.hidden || reduced.matches) return
      const tick = genieFrame(now)
      if (tick > last) {
        paint(tick / 1000)
        last = tick
      }
      frame = requestAnimationFrame(draw)
    }
    function sync() {
      cancelAnimationFrame(frame)
      // A soft trail only needs one sample per CSS pixel, even on Retina screens.
      const scale = Math.min(1, devicePixelRatio)
      canvas.width = Math.round(canvas.clientWidth * scale)
      canvas.height = Math.round(canvas.clientHeight * scale)
      ctx.scale(scale, scale)
      last = -Infinity
      if (reduced.matches) paint(0)
      else draw(performance.now())
    }
    const observer = new ResizeObserver(sync)
    observer.observe(canvas)
    observer.observe(face)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [seats, palette])
  return <canvas ref={ref} className="genie-trails" style={{ color: palette.glow }} aria-hidden="true" />
}
