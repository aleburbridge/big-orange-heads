import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { roundAudioContext } from './hostAudio'
import { CutType } from './Lettering'
import { heartExpressions } from './genie/reactions'
import { paint, paintProp } from './genie/render'
import { props } from './genie/props'
import { defaultMask, genieFinish, type Mask } from './genie/selection'
import './heartLoss.css'

// Decode during the winner banner. The clip contains two pulses and the
// explosion at 1.55s, matching --hit even when the host drops a frame.
let sound: Promise<AudioBuffer | undefined> | undefined
export function prepareHeartLoss() {
  const ctx = roundAudioContext()
  if (!ctx) return
  return (sound ??= fetch(import.meta.env.BASE_URL + 'art/heart-loss.webm')
    .then((response) => response.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes))
    .catch(() => {
      sound = undefined
      return undefined
    }))
}

function useHeartSound(paused: boolean) {
  const elapsed = useRef(0)
  useLayoutEffect(() => {
    if (paused) return
    const ctx = roundAudioContext()
    if (!ctx || ctx.state !== 'running') return
    const start = ctx.currentTime - elapsed.current
    let disposed = false
    let source: AudioBufferSourceNode | undefined
    void prepareHeartLoss()?.then((clip) => {
      const offset = ctx.currentTime - start
      if (disposed || !clip || offset >= clip.duration) return
      source = ctx.createBufferSource()
      source.buffer = clip
      source.connect(ctx.destination)
      source.start(0, offset)
    })
    return () => {
      disposed = true
      elapsed.current = ctx.currentTime - start
      source?.stop()
    }
  }, [paused])
}

function Reaction({ mask }: { mask: Mask }) {
  const actor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = actor.current!
    const finish = genieFinish()
    for (const hand of node.querySelectorAll<HTMLCanvasElement>('.loss-hand')) {
      paintProp(hand.getContext('2d')!, finish, 0, 'flinch', mask)
    }
    let disposed = false
    void heartExpressions(mask)
      .catch(() => heartExpressions(defaultMask))
      .then((faces) => {
        if (disposed) return
        node.querySelectorAll<HTMLCanvasElement>('.loss-face').forEach((canvas, i) => {
          paint(canvas.getContext('2d')!, finish, 0, true, faces[i], mask, i === 0 ? 'comedy' : 'tragedy', {
            x: 0,
            y: 0,
          })
        })
      })
    return () => {
      disposed = true
    }
  }, [mask])
  return (
    <div className="loss-genie" ref={actor} aria-hidden="true">
      {['left', 'right'].map((side) => (
        <canvas
          key={side}
          className={'loss-hand ' + side}
          width={props.flinch.width * 2}
          height={props.flinch.height * 2}
        />
      ))}
      <canvas className="loss-face grin" width="900" height="1060" />
      <canvas className="loss-face scowl" width="900" height="1060" />
    </div>
  )
}

export function HeartLoss({
  mask = defaultMask,
  remaining,
  paused,
}: {
  mask?: Mask
  remaining: number
  paused: boolean
}) {
  useHeartSound(paused)
  return (
    <section className="round-panel heart-loss" role="status">
      <div className="loss-scene">
        <Reaction mask={mask} />
        <div className="loss-hearts" aria-hidden="true">
          {Array.from({ length: remaining }, (_, i) => (
            <div className="survivor" key={i}>
              <i className="loss-heart" />
            </div>
          ))}
          <div className="lost">
            <i className="loss-heart" />
            <i className="heart-flare" />
            <i className="heart-shards" />
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} className="heart-spark" style={{ '--i': i } as CSSProperties} />
            ))}
          </div>
        </div>
        <h1>
          <CutType stock="sky">
            {remaining === 1 ? '1 heart left!' : remaining ? remaining + ' hearts left!' : 'No hearts left!'}
          </CutType>
        </h1>
      </div>
    </section>
  )
}
