import { useEffect, useRef, type ReactNode } from 'react'
import './depth.css'

// Only the scene moves. Controls, timing and game input stay outside this camera.
export function DepthScene({ children, movable }: { children: ReactNode; movable: boolean }) {
  const scene = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!scene.current || !movable) return
    const root = scene.current
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let neutral: { angle: number; pitch: number; roll: number } | undefined
    function turn(pitch: number, roll: number) {
      root.style.setProperty('--pitch', pitch.toFixed(2) + 'deg')
      root.style.setProperty('--roll', roll.toFixed(2) + 'deg')
    }
    function reset() {
      neutral = undefined
      turn(0, 0)
    }
    function point(e: PointerEvent) {
      const bounds = root.getBoundingClientRect()
      turn(
        5 * (0.5 - (e.clientY - bounds.top) / bounds.height),
        5 * ((e.clientX - bounds.left) / bounds.width - 0.5),
      )
    }
    function orient({ beta, gamma }: DeviceOrientationEvent) {
      if (beta === null || gamma === null || !Number.isFinite(beta + gamma) || root.matches(':active')) return
      const rad = Math.PI / 180
      const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad
      const right = Math.sin(gamma * rad) * Math.cos(beta * rad)
      const up = Math.sin(beta * rad)
      const normal = Math.cos(gamma * rad) * Math.cos(beta * rad)
      const pitch = Math.atan2(up * Math.cos(angle) - right * Math.sin(angle), normal)
      const roll = Math.asin(Math.max(-1, Math.min(1, right * Math.cos(angle) + up * Math.sin(angle))))
      if (neutral?.angle !== angle) {
        neutral = { angle, pitch, roll }
        turn(0, 0)
        return
      }
      turn(tilt(pitch - neutral.pitch), -tilt(roll - neutral.roll))
    }
    const motion = new AbortController()
    const options = { signal: motion.signal }
    function sync() {
      reset()
      root.removeEventListener('pointermove', point)
      window.removeEventListener('deviceorientation', orient)
      if (reduced.matches || document.hidden) return
      root.addEventListener('pointermove', point, options)
      window.addEventListener('deviceorientation', orient, options)
    }
    root.addEventListener('pointerleave', reset, options)
    document.addEventListener('visibilitychange', sync, options)
    reduced.addEventListener('change', sync, options)
    sync()
    return () => {
      motion.abort()
      reset()
    }
  }, [movable])
  return (
    <div className="depth-scene" ref={scene}>
      <div className="layers">
        <div className="night-sky" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
          <span className="butterfly" />
          <span className="butterfly" />
          <span className="butterfly" />
        </div>
        {children}
      </div>
    </div>
  )
}

function tilt(delta: number) {
  const degrees = (Math.atan2(Math.sin(delta), Math.cos(delta)) * 180) / Math.PI
  return Math.sign(degrees) * 2.5 * Math.tanh(Math.max(0, Math.abs(degrees) - 0.6) / 18)
}
