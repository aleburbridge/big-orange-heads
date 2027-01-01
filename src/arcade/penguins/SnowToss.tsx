import { useLayoutEffect, useRef } from 'react'
import { fingers, props } from '../../genie/props'
import { paintProp } from '../../genie/render'
import { defaultMask, genieFinish, type Mask } from '../../genie/selection'

const poses = { palm: 'snowRelease', curl: 'snowCurl', grip: 'snowCup' } as const

function Hand({ pose, mask, front }: { pose: keyof typeof poses; mask: Mask; front?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const part = poses[pose]
  const { width, height } = props[part]
  useLayoutEffect(() => {
    // The ball passes between the thumb and the two nearest fingers.
    const layer = front ? fingers(part, mask, 'ring', 'little') : undefined
    paintProp(ref.current!.getContext('2d')!, genieFinish(), 0, part, mask, layer)
  }, [part, mask, front])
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
