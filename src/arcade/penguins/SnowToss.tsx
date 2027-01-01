import { useLayoutEffect, useRef } from 'react'
import { facets } from '../../genie/mask'
import palm from '../../genie/pieces/palm.json'
import { handMesh, props } from '../../genie/props'
import { paintProp } from '../../genie/render'
import { defaultMask, genieFinish, type Mask } from '../../genie/selection'

// Blend the two Blender poses through one closing frame at contact.
const poses = {
  palm: facets(palm, [palm.snowRelease, 1]),
  curl: facets(palm, [palm.snowRelease, 0.5], [palm.snowCup, 0.5]),
  grip: facets(palm, [palm.snowCup, 1]),
}

function Hand({ pose, mask, front }: { pose: keyof typeof poses; mask: Mask; front?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = props.palm
  useLayoutEffect(() => {
    const mesh = handMesh('palm', mask)
    const panels = poses[pose].map(({ points }, i) => ({ points, surface: mesh[i].surface }))
    // Wrap the heel, knuckles and two nearest fingers over the ball in one continuous layer.
    const layer = front ? [...panels.slice(8, 10), ...panels.slice(12, 18), ...panels.slice(24, 48)] : panels
    paintProp(ref.current!.getContext('2d')!, genieFinish(), 0, 'palm', mask, layer)
  }, [pose, mask, front])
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
