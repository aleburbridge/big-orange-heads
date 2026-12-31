import { useEffect, useRef } from 'react'
import { paintTrail } from './render'
import { sway } from './spring'
import { genieFrame } from './timing'

// Measure from the cuffs so the palm can follow the next seat, even mid-transition.
export function GenieTrails({ seats }: { seats: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const hero = canvas.parentElement!
    const ctx = canvas.getContext('2d')!
    const face = hero.querySelector('.genie-face')!
    const cuffs = hero.querySelectorAll('.cuff')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const amber = new URLSearchParams(location.search).get('genie') === 'amber'
    let frame = 0
    let last = -Infinity
    function paint(seconds: number) {
      const box = canvas.getBoundingClientRect()
      const mask = face.getBoundingClientRect()
      const layout = getComputedStyle(canvas).getPropertyValue('--trail-layout').trim()
      const cx = mask.left + mask.width / 2 - box.left
      const cy = mask.top + mask.height * 0.62 - box.top
      const step = mask.width * 0.087
      if (!step) return
      ctx.clearRect(0, 0, box.width, box.height)
      const wave = sway(seconds, 4)
      cuffs.forEach((cuff, index) => {
        const wrist = cuff.getBoundingClientRect()
        const x = wrist.left - box.left
        const y = wrist.top - box.top
        const side = (index === 0 ? -1 : 1) * (layout === 'stacked' ? -1 : 1)
        const tip = cx + side * mask.width * 0.1
        const reach = tip - x
        const bend = mask.width * (0.35 + wave * 0.03)
        let route: string
        if (layout === 'columns') {
          // Rise between the cards, then curl around the lamp.
          const shoulder = cx + side * mask.width * 0.82
          route = `L ${x} ${Math.min(y, cy + mask.height * 0.69)}
                   C ${cx + side * mask.width * 0.68} ${cy + bend * 2.16}, ${shoulder} ${cy + bend * 0.48}, ${tip} ${cy}`
        } else if (layout === 'stacked') {
          // The pointing hand is on the right and the palm sits beside the cards.
          route = `L ${x} ${Math.min(y, cy + mask.height * 0.45)}
                   C ${x} ${cy + bend}, ${cx + side * mask.width * 0.8} ${cy + bend}, ${tip} ${cy}`
        } else if (index === 0) {
          route = `C ${x + reach * 0.4} ${y + bend * 0.1}, ${tip - reach * 0.5} ${cy + bend * 0.22}, ${tip} ${cy}`
        } else {
          route = `C ${x + reach * 0.35} ${y + bend}, ${tip - reach * 0.42} ${cy + bend * 0.72}, ${tip} ${cy}`
        }
        path.setAttribute('d', `M ${x} ${y} ${route}`)
        paintTrail(ctx, path, step, amber, seconds + index * 0.7)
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
      const scale = Math.min(2, devicePixelRatio)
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
  }, [seats])
  return <canvas ref={ref} className="genie-trails" aria-hidden="true" />
}
