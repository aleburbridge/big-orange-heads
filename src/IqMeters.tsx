import { useId, type CSSProperties } from 'react'
import { ArrowRight, Heart } from 'lucide-react'
import { Scrap, Star } from './common'
import { CutType } from './Lettering'
import { DotType, lampWidth, pitch } from './DotType'
import { shownIq, type IqRecap } from './iqRecap'
import type { MatchView } from './views'
import './iqMeters.css'

function change(delta: number) {
  return (delta < 0 ? '−' : delta > 0 ? '+' : '±') + Math.abs(delta) + ' IQ'
}

type Props = {
  recap: IqRecap
  game: Pick<MatchView, 'reign' | 'number' | 'genieName' | 'hearts' | 'cue'>
}

// A hundred lamps in 25 columns, lit from the bottom of each column up.
const lamps = Array.from(
  { length: 100 },
  (_, i) => 'M' + (Math.floor(i / 4) + 0.1) + ' ' + (3.5 - (i % 4)) + 'h.8',
)

function Meter({ name, value, maximum }: { name: string; value: number; maximum: number }) {
  const grid = useId()
  const width = Math.max(3, String(maximum).length) * 6 + 1
  const lit = Math.ceil((100 * value) / maximum)
  return (
    <div
      className="iq-gauge"
      role="meter"
      aria-label={name + ' IQ'}
      aria-valuemin={0}
      aria-valuemax={maximum}
      aria-valuenow={value}
      aria-valuetext={value + ' IQ'}
    >
      <svg className="iq-unit" viewBox="-120 -20 240 40" aria-hidden="true">
        <path d="M-114 0H-34M34 0H114" stroke="currentColor" strokeWidth="5" strokeDasharray="5 4" />
        <DotType message>IQ</DotType>
      </svg>
      <svg className="iq-digits" viewBox={[-width / 2, -3.5, width, 7].join(' ')} aria-hidden="true">
        <defs>
          <pattern id={grid} width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse">
            <circle cx=".5" cy=".5" r={lampWidth / 2} fill="#372827" />
          </pattern>
        </defs>
        <rect x={-width / 2} y="-3.5" width={width} height="7" fill={'url(#' + grid + ')'} />
        <g transform={'scale(' + 1 / pitch + ')'}>
          <DotType>{value}</DotType>
        </g>
      </svg>
      <svg className="iq-bank" viewBox="0 0 25 4" aria-hidden="true">
        <path d={lamps.join('')} stroke="#392826" />
        <path d={lamps.slice(0, lit).join('')} stroke="currentColor" />
      </svg>
    </div>
  )
}

function Ticket({
  recap,
  player,
  progress,
}: {
  recap: IqRecap
  player: IqRecap['humans'][number]
  progress: number
}) {
  const { name, face, delta, count } = player
  const { stage, maximum } = recap
  const hit = stage === 'hit' && delta < 0
  return (
    <div className="iq-seat" data-hit={hit || undefined}>
      <div className="iq-ticket">
        <Scrap kind="human" face={face} />
        <strong className={Array.from(name).length > 10 ? 'long-name' : undefined}>{name}</strong>
        <Meter name={name} value={shownIq(player, progress)} maximum={maximum} />
        {count > 1 && <span className="iq-count">×{count}</span>}
        {(stage === 'total' || delta !== 0) && (
          <b key={stage} data-change={delta < 0 ? 'loss' : delta > 0 ? 'gain' : 'same'}>
            {change(delta)}
          </b>
        )}
      </div>
    </div>
  )
}

export function IqMeters({ recap, game }: Props) {
  const { humans, stage, label } = recap
  const { reign, number, genieName, hearts, cue } = game
  const progress = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : recap.progress
  const status = humans
    .filter((p) => stage === 'total' || p.delta)
    .map((p) => p.name + (p.count > 1 ? ' ×' + p.count : '') + ' ' + change(p.delta))
    .join(', ')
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
          Reign {reign} / Round {number}
        </div>
        <div className="iq-mouth">
          <div className="iq-call" key={label}>
            {label && (
              <>
                <Star />
                <h2 className={label.length > 16 ? 'wide' : undefined}>{label}</h2>
                <Star />
              </>
            )}
          </div>
          <div className="iq-lineup">
            {humans.map((player) => (
              <Ticket key={player.id} recap={recap} player={player} progress={progress} />
            ))}
          </div>
        </div>
        <footer>
          <span className={Array.from(genieName).length > 12 ? 'long-name' : undefined}>
            Genie · {genieName}
          </span>
          <span role="img" aria-label={hearts + ' of 3 hearts'}>
            {[0, 1, 2].map((i) => (
              <Heart key={i} aria-hidden="true" fill={i < hearts ? 'currentColor' : 'none'} />
            ))}
          </span>
          <span>
            Next <ArrowRight aria-hidden="true" /> {hearts ? 'Wishes' : 'Showdown'}
          </span>
        </footer>
      </div>
    </section>
  )
}
