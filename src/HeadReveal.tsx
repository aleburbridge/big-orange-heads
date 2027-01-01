import { useEffect, useRef, type CSSProperties } from 'react'
import { paintProp } from './genie/render'
import { defaultMask, genieFinish, type Mask } from './genie/selection'
import { paintSmoke, smokePalette } from './genie/smoke'
import { genieFrame, stepGenieMotion } from './genie/timing'
import { CutType } from './Lettering'
import { Scrap } from './common'
import type { MatchView } from './views'
import './headReveal.css'

type Props = { players: NonNullable<MatchView['newHeads']>; mask?: Mask; paused: boolean }

// The portrait still resolves if a host disables muted playback.
function playSmoke(video: HTMLVideoElement) {
  void video.play().catch(() => {})
}

function Spell({ mask = defaultMask, paused }: Pick<Props, 'mask' | 'paused'>) {
  const hand = useRef<HTMLCanvasElement>(null)
  const zap = useRef<HTMLCanvasElement>(null)
  const smoke = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const canvas = zap.current!
    const [motion] = canvas.getAnimations()
    if (!motion || paused) return
    const finish = genieFinish()
    paintProp(hand.current!.getContext('2d')!, finish, 0, 'point', mask)
    const palette = smokePalette(mask, finish)
    canvas.style.color = palette.glow
    const ctx = canvas.getContext('2d')!
    // Follow the CSS timeline so the curls respect pauses and each player’s stagger.
    let frame = 0
    let last = -Infinity
    function draw() {
      const timing = motion.effect!.getComputedTiming()
      const tick = genieFrame(Number(timing.localTime) - (timing.delay ?? 0))
      if (tick >= Number(timing.duration)) return
      if (tick >= 0 && tick !== last) {
        last = tick
        ctx.clearRect(0, 0, 600, 600)
        // The finger pivots at (68%, 18%). Strike just above the eyes.
        paintSmoke(ctx, [408, 108, 340, 157, 380, 242, 300, 330], 35, tick / 220, 'point', palette)
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [mask, paused])

  useEffect(() => {
    const video = smoke.current!
    const progress = video.getAnimations()[0]?.effect?.getComputedTiming().progress
    if (paused) video.pause()
    else if (progress && progress < 1) playSmoke(video)
  }, [paused])

  return (
    <>
      <canvas className="head-zap" ref={zap} width="600" height="600" aria-hidden="true" />
      <canvas
        className="head-hand"
        ref={hand}
        width="510"
        height="190"
        onAnimationStart={stepGenieMotion}
        aria-hidden="true"
      />
      <video
        className="head-smoke"
        ref={smoke}
        preload="auto"
        muted
        playsInline
        aria-hidden="true"
        onAnimationStart={({ currentTarget }) => {
          if (!paused) playSmoke(currentTarget)
        }}
      >
        <source
          media="(prefers-reduced-motion: no-preference)"
          src={import.meta.env.BASE_URL + 'art/head-smoke.mp4'}
          type="video/mp4"
        />
      </video>
    </>
  )
}

export function HeadReveal({ players, mask, paused }: Props) {
  const count = players.length
  return (
    <section
      className="head-reveal"
      role="status"
      data-paused={paused || undefined}
      style={
        {
          '--columns': count > 4 ? Math.ceil(count / 2) : count,
          '--narrow': Math.min(count, 2),
        } as CSSProperties
      }
    >
      {/* Key out the black plate without relying on browser-specific alpha video codecs. */}
      <svg width="0" height="0" aria-hidden="true">
        <filter id="head-smoke-key" colorInterpolationFilters="sRGB">
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  1.2 1.2 1.2 0 -0.04" />
        </filter>
      </svg>
      <div className="head-rays" aria-hidden="true" />
      <div className="head-stars" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <h1>
        <CutType stock="sky">{count === 1 ? 'Big Orange Head!!!' : 'Big Orange Heads!!!'}</CutType>
      </h1>
      <div className="head-cast">
        {players.map(({ id, name, face }, i) => (
          <div className="head-player" key={id} style={{ '--delay': i * 95 + 'ms' } as CSSProperties}>
            <div className="head-suit" />
            <div className="head-portrait">
              <Scrap kind="human" face={face} />
              <Scrap kind="orange" />
              <Spell mask={mask} paused={paused} />
            </div>
            <strong style={{ '--letters': Math.max(8, Array.from(name).length) } as CSSProperties}>
              {name}
            </strong>
          </div>
        ))}
      </div>
    </section>
  )
}
