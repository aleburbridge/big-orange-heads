import { useEffect, useRef, type ReactNode } from 'react'
import './depth.css'

// One pose for all projections under the same root. Only .layers turns.
export function useDepthTilt<T extends HTMLElement>(
  movable: boolean,
  { pitch: maxPitch, roll: maxRoll } = { pitch: 2.5, roll: 2.5 },
) {
  const scene = useRef<T>(null)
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
        maxPitch * (1 - (2 * (e.clientY - bounds.top)) / bounds.height),
        maxRoll * ((2 * (e.clientX - bounds.left)) / bounds.width - 1),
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
  }, [movable, maxPitch, maxRoll])
  return scene
}

export function DepthScene({
  children,
  movable = false,
  backdrop,
  pointerTilt,
}: {
  children: ReactNode
  movable?: boolean
  backdrop?: ReactNode
  pointerTilt?: { pitch: number; roll: number }
}) {
  const scene = useDepthTilt<HTMLDivElement>(movable, pointerTilt)
  return (
    <div className="depth-scene" ref={scene}>
      <div className="backdrop-camera" aria-hidden="true">
        <div className="layers">
          {backdrop}
          <div className="night-sky">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
            <span className="butterfly" />
            <span className="butterfly" />
            <span className="butterfly" />
          </div>
        </div>
      </div>
      <div className="stage-camera">
        <div className="layers">{children}</div>
      </div>
    </div>
  )
}

function tilt(delta: number) {
  const degrees = (Math.atan2(Math.sin(delta), Math.cos(delta)) * 180) / Math.PI
  return Math.sign(degrees) * 2.5 * Math.tanh(Math.max(0, Math.abs(degrees) - 0.6) / 18)
}
