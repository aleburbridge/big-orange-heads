import type { ReactNode } from 'react'
import { DepthScene } from '../DepthScene'
import './palace.css'

function sky(showMoon: boolean) {
  return (
    <div className="cloud-palace">
      <div className="sky-print" />
      {showMoon && <div className="copper-moon" />}
      <div className="far-clouds" />
      <div className="near-clouds" />
    </div>
  )
}

export function CloudPalace({
  children,
  movable,
  showMoon = true,
}: {
  children: ReactNode
  movable: boolean
  showMoon?: boolean
}) {
  return (
    <DepthScene movable={movable} backdrop={sky(showMoon)} pointerTilt={{ pitch: 3.5, roll: 6.4 }}>
      {children}
    </DepthScene>
  )
}
