import type { ReactNode } from 'react'
import { DepthScene } from '../DepthScene'
import './palace.css'

const sky = (
  <div className="cloud-palace">
    <div className="sky-print" />
    <div className="copper-moon" />
    <div className="far-clouds" />
    <div className="near-clouds" />
  </div>
)

export function CloudPalace({ children, movable }: { children: ReactNode; movable: boolean }) {
  return (
    <DepthScene movable={movable} backdrop={sky} pointerTilt={{ pitch: 3.5, roll: 6.4 }}>
      {children}
    </DepthScene>
  )
}
