import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { Gem } from 'lucide-react'
import { countdownBeep } from './hostAudio'
import { HashBrown } from './HashBrown'
import { countingHand, props } from './genie/props'
import { paintProp } from './genie/render'
import { defaultMask, genieFinish, type Mask } from './genie/selection'
import { genieFrame } from './genie/timing'
import type { RoundCue } from './messages'
import './round-panel.css'

export type CountdownProps = { count: number; mask?: Mask; onShow?: (count: number) => void }
function CountingHand({ count, mask = defaultMask, onShow }: CountdownProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(count)
  useLayoutEffect(() => {
    const hand = canvas.current!
    const ctx = hand.getContext('2d')!
    const finish = genieFinish()
    const show = (pose: number) => {
      paintProp(ctx, finish, 0, 'count', mask, countingHand(mask, pose))
      if (pose) onShow?.(pose)
    }
    const consecutive = previous.current === count + 1
    previous.current = count
    // The first beat, reconnects and reduced motion go straight to the requested pose.
    if (!consecutive || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(count)
      return
    }

    // Snap shut on the beat. Change to the new count at the peak of the wrist turn.
    show(0)
    const start = genieFrame(performance.now())
    let frame = 0
    let last = 0
    function turn(now: number) {
      const elapsed = genieFrame(now) - start
      if (elapsed > last) {
        if (last < 150 && elapsed >= 150) show(count)
        hand.style.rotate = elapsed < 300 ? -9 * Math.sin((Math.PI * elapsed) / 300) + 'deg' : ''
        last = elapsed
      }
      if (elapsed < 300) frame = requestAnimationFrame(turn)
    }
    frame = requestAnimationFrame(turn)
    return () => {
      cancelAnimationFrame(frame)
      hand.style.rotate = ''
    }
  }, [count, mask, onShow])
  return (
    <>
      <canvas
        ref={canvas}
        className="round-count"
        width={props.count.width * 2}
        height={props.count.height * 2}
        aria-hidden="true"
      />
      <span className="read-title">{count}</span>
    </>
  )
}

// Change the artwork across both screens, including a controller in a portal,
// without changing the shared clock, audio or round messages.
export const CountdownDisplay = createContext(CountingHand)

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
  const Count = useContext(CountdownDisplay)
  if (!phone && cue.kind === 'enter') return null
  return (
    <div className={'round-panel cue-' + cue.kind} role="status">
      {cue.kind === 'countdown' && ball && <strong className="ball-number">You're ball {ball}</strong>}
      {cue.kind === 'countdown' ? (
        <Count count={cue.count} mask={mask} onShow={phone ? undefined : countdownBeep} />
      ) : (
        <div className="round-banner">
          {'winner' in cue && (cue.side === 'humans' ? <HashBrown /> : <Gem aria-hidden="true" />)}
          <strong>{'winner' in cue ? cue.winner : 'Get ready'}</strong>
        </div>
      )}
    </div>
  )
}
