import { useLayoutEffect, useRef } from 'react'
import { facets } from '../../genie/mask'
import palm from '../../genie/pieces/palm.json'
import { handMesh, props } from '../../genie/props'
import { paintProp } from '../../genie/render'
import { defaultMask, genieFinish, type Mask } from '../../genie/selection'

// Sample the existing Blender grip between the two end poses for one frame.
const curl = facets(palm, [palm.grip, 0.45])

// Palm panels 36–71 are the three near fingers, 72–80 are the thumb.
// As in Phone Throw, draw just the panels cupping the object over it.
const firstFrontPanel = { palm: 72, curl: 48, grip: 36 }

function Hand({ pose, mask, front }: { pose: keyof typeof firstFrontPanel; mask: Mask; front?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const part = pose === 'curl' ? 'palm' : pose
  const { width, height } = props[part]
  useLayoutEffect(() => {
    const mesh = handMesh(part, mask)
    const panels =
      pose === 'curl' ? mesh.map(({ surface }, i) => ({ surface, points: curl[i].points })) : mesh
    const layer = front ? panels.slice(firstFrontPanel[pose], 81) : panels
    paintProp(ref.current!.getContext('2d')!, genieFinish(), 0, part, mask, layer)
  }, [part, pose, mask, front])
  return <canvas ref={ref} className={pose} width={width} height={height} />
}

export function SnowToss({ mask = defaultMask }: { mask?: Mask }) {
  return (
    <span className="snow-toss">
      <Hand pose="palm" mask={mask} />
      <Hand pose="curl" mask={mask} />
      <Hand pose="grip" mask={mask} />
      <span className="ball" />
      <Hand pose="palm" mask={mask} front />
      <Hand pose="curl" mask={mask} front />
      <Hand pose="grip" mask={mask} front />
    </span>
  )
}
