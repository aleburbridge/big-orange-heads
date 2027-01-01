import { useEffect, useLayoutEffect, useRef } from 'react'
import { Gem } from 'lucide-react'
import { countdownBeep } from './hostAudio'
import { HashBrown } from './HashBrown'
import { countingHand, props } from './genie/props'
import { paintProp } from './genie/render'
import { defaultMask, genieFinish, type Mask } from './genie/selection'
import { spring } from './genie/spring'
import { genieFrame, stepGenieMotion } from './genie/timing'
import type { RoundCue } from './messages'
import './round-panel.css'

function CountingHand({ count, mask = defaultMask }: { count: number; mask?: Mask }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(count)
  useLayoutEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const finish = genieFinish()
    // A reconnect or a skipped beat goes directly to the current pose.
    const fold = previous.current === count + 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches
    previous.current = count
    const start = genieFrame(performance.now())
    let frame = 0
    let last = -Infinity
    function draw(now: number) {
      const tick = genieFrame(now)
      const progress = fold ? (tick - start) / 250 : 1
      if (tick > last) {
        const pose = countingHand(mask, count + 1 - spring(progress))
        paintProp(ctx, finish, 0, 'count', mask, pose)
        last = tick
      }
      if (progress < 1) frame = requestAnimationFrame(draw)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [count, mask])
  return (
    <>
      <canvas
        ref={canvas}
        className="round-count"
        width={props.count.width * 2}
        height={props.count.height * 2}
        aria-hidden="true"
        onAnimationStart={stepGenieMotion}
      />
      <span className="read-title">{count}</span>
    </>
  )
}

export function RoundPanel({
  cue,
  mask,
  phone = false,
  ball,
}: {
  cue: RoundCue
  mask?: Mask
  phone?: boolean
  ball?: number
}) {
  const count = cue.kind === 'countdown' ? cue.count : 0
  useEffect(() => {
    if (!phone && count) countdownBeep(count)
  }, [phone, count])
  if (!phone && cue.kind === 'enter') return null
  return (
    <div className={'round-panel cue-' + cue.kind} role="status">
      {cue.kind === 'countdown' && ball && <strong className="ball-number">You're ball {ball}</strong>}
      {cue.kind === 'countdown' ? (
        <CountingHand count={cue.count} mask={mask} />
      ) : (
        <div className="round-banner">
          {'winner' in cue && (cue.side === 'humans' ? <HashBrown /> : <Gem aria-hidden="true" />)}
          <strong>{'winner' in cue ? cue.winner : 'Get ready'}</strong>
        </div>
      )}
    </div>
  )
}
