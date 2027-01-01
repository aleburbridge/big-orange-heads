import { useLayoutEffect, useRef } from 'react'
import { facets } from '../../genie/mask'
import palm from '../../genie/pieces/palm.json'
import { handMesh, props } from '../../genie/props'
import { paintProp } from '../../genie/render'
import { defaultMask, genieFinish, type Mask } from '../../genie/selection'

// Each pose preserves the default hand’s joint lengths, including the closing frame.
const poses = {
  palm: facets(palm, [palm.snowRelease, 1]),
  curl: facets(palm, [palm.snowCurl, 1]),
  grip: facets(palm, [palm.snowCup, 1]),
}

function Hand({ pose, mask, front }: { pose: keyof typeof poses; mask: Mask; front?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = props.palm
  useLayoutEffect(() => {
    const mesh = handMesh('palm', mask)
    const panels = poses[pose].map(({ points }, i) => ({ points, surface: mesh[i].surface }))
    // The default open palm shows the thumb in front. The cupped hand wraps
    // the heel, knuckles and two near fingers around the ball.
    const layer = !front
      ? panels
      : pose === 'palm'
        ? panels.slice(72, 81)
        : [...panels.slice(8, 10), ...panels.slice(12, 18), ...panels.slice(24, 48)]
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
