import { useEffect, useRef, useState, useId, type CSSProperties } from 'react'
import { ArrowRight, Heart } from 'lucide-react'
import { Scrap, Star } from './common'
import { CutType } from './Lettering'
import { DotType } from './DotType'
import type { IqRecap } from './views'
import type { MatchView } from './views'
import './iqMeters.css'

function signed(delta: number) {
  return (delta > 0 ? '+' : '') + delta
}

type Props = {
  recap: IqRecap
  game: Pick<MatchView, 'reign' | 'number' | 'genieName' | 'hearts' | 'cue' | 'paused'>
}

// Fill each column from the bottom up.
const columns = 20
const rows = 5
const lamps = Array.from(
  { length: columns * rows },
  (_, i) => 'M' + (Math.floor(i / rows) + 0.1) + ' ' + (rows - 0.5 - (i % rows)) + 'h.8',
)

function Meter({
  name,
  value,
  maximum,
  change,
}: {
  name: string
  value: number
  maximum: number
  change: number
}) {
  const grid = useId()
  const digits = change ? signed(change) : String(value)
  const width = Math.max(3, String(maximum).length, digits.length) * 6 + 1
  // A new pass starts at 101, so exact hundreds still fill the entire bank.
  const wrapped = value > lamps.length
  const overflow = wrapped ? ((value - 1) % lamps.length) + 1 : 0
  return (
    <div
      className="iq-gauge"
      data-wrapped={wrapped || undefined}
      data-change={change < 0 ? 'loss' : change > 0 ? 'gain' : undefined}
      role="meter"
      aria-label={name + ' IQ'}
      aria-valuemin={0}
      aria-valuemax={maximum}
      aria-valuenow={value}
      aria-valuetext={digits + ' IQ'}
    >
      <svg className="iq-digits" viewBox={[-width / 2, -3.5, width, 7].join(' ')} aria-hidden="true">
        <defs>
          <pattern id={grid} width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse">
            <circle cx=".5" cy=".5" r={0.405} fill="#372827" />
          </pattern>
        </defs>
        <rect x={-width / 2} y="-3.5" width={width} height="7" fill={'url(#' + grid + ')'} />
        <DotType y={-3.5} width={digits.length * 6 - 1} height={7}>
          {digits}
        </DotType>
      </svg>
      <svg
        className="iq-bank"
        viewBox={`0 0 ${columns} ${rows}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={lamps.join('')} stroke="#392826" />
        <path d={lamps.slice(overflow, value).join('')} stroke="currentColor" />
        {wrapped && <path className="iq-overflow" d={lamps.slice(0, overflow).join('')} />}
      </svg>
    </div>
  )
}

function Ticket({
  player,
  progress,
  maximum,
}: {
  player: IqRecap['humans'][number]
  progress: number
  maximum: number
}) {
  const { name, face, before, after } = player
  const delta = after - before
  const change = progress > 0 && progress < 1 ? delta : 0
  const value = after - Math.round(delta * (1 - progress))
  const length = Array.from(name).length
  return (
    <div className="iq-seat" data-hit={change !== 0 || undefined}>
      <div className="iq-ticket">
        <Scrap kind="human" face={face} />
        <strong
          className={length > 10 ? 'long-name' : undefined}
          style={{ '--letters': length } as CSSProperties}
        >
          <CutType>{name}</CutType>
        </strong>
        <Meter name={name} value={value} maximum={maximum} change={change} />
      </div>
    </div>
  )
}

// The match clock is held during results. Pause the visual tally with the host.
function useTallyTime(paused: boolean) {
  const elapsed = useRef(0)
  const [time, setTime] = useState(0)
  useEffect(() => {
    if (paused || elapsed.current >= 3400) return
    const start = performance.now() - elapsed.current
    const timer = setInterval(() => {
      elapsed.current = performance.now() - start
      setTime(elapsed.current)
      if (elapsed.current >= 3400) clearInterval(timer)
    }, 50)
    return () => clearInterval(timer)
  }, [paused])
  return time
}

export function IqMeters({ recap, game }: Props) {
  const { humans, maximum } = recap
  const { reign, number, genieName, hearts, cue } = game
  const time = useTallyTime(game.paused)
  const stage = time < 2000 ? 'opening' : time < 2600 ? 'reason' : 'hit'
  const label =
    stage === 'opening' ? '' : cue && 'side' in cue && cue.side === 'genie' ? 'Humans lost' : 'Humans won'
  const progress =
    matchMedia('(prefers-reduced-motion: reduce)').matches || cue?.kind === 'return'
      ? 1
      : Math.max(0, Math.min(1, (time - 2600) / 800))
  const status = humans.map((p) => p.name + ' ' + p.before + ' to ' + p.after + ' IQ').join(', ')
  return (
    <section
      className={'round-panel iq-recap' + (cue?.kind === 'return' ? ' cue-return' : '')}
      aria-label="Round results"
      data-stage={stage}
      style={{ '--count': humans.length } as CSSProperties}
    >
      <span className="read-title" role="status" aria-atomic="true">
        {[label, status].filter(Boolean).join('. ')}
      </span>
      <div className="iq-stage">
        <div className="iq-eyes" aria-hidden="true" />
        <h1>
          <CutType stock="sky">Results</CutType>
        </h1>
        <div className="iq-round">
          <CutType>{'Reign ' + reign + ' / Round ' + number}</CutType>
        </div>
        <div className="iq-mouth">
          <div className="iq-call" key={label}>
            {label && (
              <>
                <Star />
                <h2 style={{ '--letters': label.length } as CSSProperties}>
                  <CutType stock="book">{label}</CutType>
                </h2>
                <Star />
              </>
            )}
          </div>
          <div className="iq-lineup">
            {humans.map((player) => (
              <Ticket key={player.id} maximum={maximum} player={player} progress={progress} />
            ))}
          </div>
        </div>
        <footer>
          <span
            className="iq-genie"
            style={{ '--letters': Array.from(genieName).length + 7 } as CSSProperties}
          >
            <CutType>{'Genie / ' + genieName}</CutType>
          </span>
          <span role="img" aria-label={hearts + ' of 3 hearts'}>
            {[0, 1, 2].map((i) => (
              <Heart key={i} aria-hidden="true" fill={i < hearts ? 'currentColor' : 'none'} />
            ))}
          </span>
          <span>
            <CutType>Next</CutType> <ArrowRight aria-hidden="true" />{' '}
            <CutType>{hearts ? 'Wishes' : 'Showdown'}</CutType>
          </span>
        </footer>
      </div>
    </section>
  )
}
