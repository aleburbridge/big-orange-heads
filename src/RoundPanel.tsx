import { useLayoutEffect, useRef } from 'react'
import { GenieMeter } from './IqMeters'
import type { GenieProgress } from './iqRecap'
import { genieousnessPerWin } from './gameState'
import { minigames } from './catalog'
import { playCountdown } from './hostAudio'
import { Scrap, showdownLabel } from './common'
import { CutType } from './Lettering'
import { HashBrown } from './HashBrown'
import { countingHand, props } from './genie/props'
import { paintProp } from './genie/render'
import { defaultMask, genieFinish, portrait, type Mask } from './genie/selection'
import { genieFrame } from './genie/timing'
import type { RoundCue } from './messages'
import './round-panel.css'

type CountdownProps = { count: number; mask?: Mask; onShow?: typeof playCountdown }
function CountingHand({ count, mask = defaultMask, onShow }: CountdownProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(count)
  useLayoutEffect(() => {
    const hand = canvas.current!
    const ctx = hand.getContext('2d')!
    const finish = genieFinish()
    let stopSound: ReturnType<typeof playCountdown>
    const show = (pose: number) => {
      paintProp(ctx, finish, 0, 'count', mask, countingHand(mask, pose))
      if (pose) stopSound = onShow?.(pose)
    }
    const consecutive = previous.current === count + 1
    previous.current = count
    // The first beat, reconnects and reduced motion go straight to the requested pose.
    if (!consecutive || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(count)
      return stopSound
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
      stopSound?.()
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

export function RoundPanel({
  cue,
  mask,
  phone = false,
  game,
  genieResult,
}: {
  cue: RoundCue
  mask?: Mask
  phone?: boolean
  game: string
  genieResult?: { total: number; progress?: GenieProgress; paused?: boolean }
}) {
  const inGame = minigames[game]?.countdown === 'in-game'
  const count = inGame && cue.kind === 'countdown' ? cue.count : undefined
  useLayoutEffect(() => {
    if (!phone && count) return playCountdown(count)
  }, [count, phone])
  // The island clock draws these digits on both screens.
  if (count)
    return (
      <span className="read-title" role="status">
        {count}
      </span>
    )
  if (cue.kind === 'intro' || (cue.kind === 'enter' && (!phone || inGame))) return null
  if ('showdown' in cue)
    return (
      <div className={'round-panel showdown-splash cue-' + cue.kind} role="status">
        <div className="showdown-poster">
          <Scrap kind="point" />
          <img src={portrait(mask)} alt="" />
          <Scrap kind="point" />
          <h1>
            <CutType stock="sky">{showdownLabel}</CutType>
          </h1>
          <strong>One human becomes the next Genie</strong>
        </div>
      </div>
    )
  return (
    <div className={'round-panel cue-' + cue.kind} role="status">
      {cue.kind === 'countdown' ? (
        <CountingHand count={cue.count} mask={mask} onShow={phone ? undefined : playCountdown} />
      ) : (
        <div className="round-banner">
          {'winner' in cue &&
            (cue.side === 'humans' ? (
              <HashBrown />
            ) : (
              <img className="winner-mask" src={portrait(mask)} alt="" />
            ))}
          <strong>
            {'winner' in cue ? (
              phone ? (
                cue.winner
              ) : (
                <CutType stock="book">{cue.winner}</CutType>
              )
            ) : (
              'Get ready'
            )}
          </strong>
          {cue.kind === 'result' &&
            cue.side === 'genie' &&
            genieResult &&
            (phone ? (
              <span className="genie-gain">
                +{genieousnessPerWin} Genieousness · {genieResult.total} total
              </span>
            ) : (
              genieResult.progress !== undefined && <GenieMeter {...genieResult} />
            ))}
        </div>
      )}
    </div>
  )
}
