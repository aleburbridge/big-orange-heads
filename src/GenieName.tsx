import type { CSSProperties } from 'react'
import './confetti.css'

// Keep the cuts and trajectories fixed across snapshots, independent of the game's random draws.
const scraps = Array.from({ length: 64 }, (_, i) => {
  const side = i % 2 ? 1 : -1
  const fan = ((i * 23) % 65) / 65
  const style = {
    '--out': side * (0.14 + fan * 0.86),
    '--up': 1 - fan * 0.52 + 0.15 * Math.sin(i * 5),
    '--size': 0.55 + ((i * 13) % 19) / 24,
    '--delay': 130 + ((i * 31) % 130) + 'ms',
    '--flight': 2050 + ((i * 263) % 1200) + 'ms',
    '--turn': 420 + ((i * 71) % 490) + 'ms',
    '--angle': ((i * 137) % 360) + 'deg',
  } as CSSProperties
  return <i key={i} style={style} />
})

export function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {scraps}
    </span>
  )
}

export function GenieName({ children }: { children: string }) {
  return (
    <span className="genie-name">
      {children}
      <Confetti />
    </span>
  )
}
