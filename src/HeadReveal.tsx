import { useEffect, useRef, type CSSProperties } from 'react'
import { castingHand, props } from './genie/props'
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
    const palm = hand.current!
    const handContext = palm.getContext('2d')!
    const palette = smokePalette(mask, finish)
    canvas.style.color = palette.glow
    const ctx = canvas.getContext('2d')!
    // Follow the CSS timeline so the curls respect pauses and each player’s stagger.
    let frame = 0
    let last = -Infinity
    const open = castingHand(mask, 0)
    const cast = castingHand(mask, 1)
    let pose: typeof open | undefined
    function draw() {
      const timing = motion.effect!.getComputedTiming()
      const tick = genieFrame(Number(timing.localTime) - (timing.delay ?? 0))
      if (tick !== last && canvas.clientWidth) {
        last = tick
        // Snap the fingers down on the first frame of the zap.
        const next = tick < 0 ? open : cast
        if (pose !== next) {
          pose = next
          paintProp(handContext, finish, 0, 'spell', mask, pose.panels)
        }
        if (tick >= Number(timing.duration)) return
        if (tick >= 0) {
          ctx.clearRect(0, 0, 600, 600)
          // The zap canvas starts 32% above the portrait. The palm pivots at
          // (74%, 68%) around a point 9% down the portrait in every layout.
          const scale = (600 / canvas.clientWidth) * (palm.clientWidth / palm.width)
          for (const [i, tip] of cast.tips.entries()) {
            const x = 300 + (tip.x - palm.width * 0.74) * scale
            const y = 246 + (tip.y - palm.height * 0.68) * scale
            const spread = i - 2
            const target = 300 + spread * 50
            // Bend the center trail around the fingertip immediately below it.
            paintSmoke(
              ctx,
              [x, y, x + (i === 2 ? -46 : spread * 16), y + 82, target, 433, target, 506 + spread ** 2 * 8],
              17,
              tick / 220 + i * 1.7,
              'point',
              palette,
            )
            const light = ctx.createRadialGradient(x, y, 0, x, y, 40)
            light.addColorStop(0, 'white')
            light.addColorStop(0.24, palette.glow)
            light.addColorStop(1, 'transparent')
            ctx.fillStyle = light
            ctx.fillRect(x - 40, y - 40, 80, 80)
          }
        }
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
      <canvas
        className="head-hand"
        ref={hand}
        width={props.spell.width}
        height={props.spell.height}
        onAnimationStart={stepGenieMotion}
        aria-hidden="true"
      />
      <canvas className="head-zap" ref={zap} width="600" height="600" aria-hidden="true" />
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
          src={import.meta.env.BASE_URL + 'assets/sprites/art/head-smoke.webm'}
          type="video/webm"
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
          <feColorMatrix values="0.82 0 0 0 0.18  0 0.82 0 0 0.18  0 0 0.82 0 0.18  0.82 0.82 0.82 0 -0.04" />
        </filter>
      </svg>
      <h1>
        <CutType stock="sky">{count === 1 ? 'Big Orange Head!!!' : 'Big Orange Heads!!!'}</CutType>
      </h1>
      <div className="head-cast">
        {players.map(({ id, name, face }, i) => (
          <div className="head-player" key={id} style={{ '--delay': i * 200 + 'ms' } as CSSProperties}>
            <div className="head-suit" />
            <div className="head-portrait">
              <div className="head-burst" aria-hidden="true">
                {Array.from({ length: count === 1 ? 32 : 14 }, (_, i) => (
                  <i
                    key={i}
                    className={i % 3 === 1 ? 'head-butterfly' : 'head-star'}
                    style={{ '--i': i } as CSSProperties}
                  />
                ))}
              </div>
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
