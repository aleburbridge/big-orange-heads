import { genieHearts } from './messages'
import { genieousnessPerWin } from './gameState'
import { useId, type CSSProperties } from 'react'
import { ArrowRight, Heart } from 'lucide-react'
import { Scrap, Star } from './common'
import { CutType } from './Lettering'
import { DotType, IqLights, lampWidth, pitch } from './DotType'
import { useIqSounds } from './iqAudio'
import { genieHoverMs, shownIq, type GenieProgress, type IqRecap } from './iqRecap'
import type { MatchView } from './views'
import './iqMeters.css'

function signed(delta: number) {
  return (delta > 0 ? '+' : '') + delta
}

type Props = {
  recap: IqRecap
  game: Pick<MatchView, 'reign' | 'number' | 'genieName' | 'hearts' | 'cue' | 'paused'>
}

function Meter({
  name,
  value,
  maximum,
  change,
  unit = 'IQ',
}: {
  name: string
  value: number
  maximum: number
  change: number
  unit?: string
}) {
  const grid = useId()
  const digits = change ? signed(change) : String(value)
  const width = Math.max(3, String(maximum).length, digits.length) * 6 + 1
  return (
    <div
      className="iq-gauge"
      data-wrapped={value > 100 || undefined}
      data-change={change < 0 ? 'loss' : change > 0 ? 'gain' : undefined}
      role="meter"
      aria-label={name + ' ' + unit}
      aria-valuemin={0}
      aria-valuemax={maximum}
      aria-valuenow={value}
      aria-valuetext={digits + ' ' + unit}
    >
      <svg className="iq-digits" viewBox={[-width / 2, -3.5, width, 7].join(' ')} aria-hidden="true">
        <defs>
          <pattern id={grid} width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse">
            <circle cx=".5" cy=".5" r={lampWidth / 2} fill="#372827" />
          </pattern>
        </defs>
        <rect x={-width / 2} y="-3.5" width={width} height="7" fill={'url(#' + grid + ')'} />
        <g transform={'scale(' + 1 / pitch + ')'}>
          <DotType>{digits}</DotType>
        </g>
      </svg>
      <svg key={value} className="iq-bank" viewBox="0 0 20 5" preserveAspectRatio="none" aria-hidden="true">
        <IqLights value={value} />
      </svg>
    </div>
  )
}

const genieGain = [{ delta: genieousnessPerWin }]

export function GenieMeter({
  total,
  progress = 1,
  paused = false,
}: {
  total: number
  progress?: GenieProgress
  paused?: boolean
}) {
  const tally = progress === 'hover' ? 1 : progress
  useIqSounds(genieGain, tally, paused)
  const score = { current: total, delta: genieousnessPerWin }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const value = progress === 'hover' ? total - score.delta : shownIq(score, reduced ? 1 : tally)
  return (
    <div
      className="genie-meter"
      data-hit={tally < 1 || undefined}
      style={{ '--genie-hover': genieHoverMs + 'ms' } as CSSProperties}
    >
      <CutType stock="book">{'+' + score.delta + ' Genieousness'}</CutType>
      <Meter
        name="Genie’s"
        unit="Genieousness"
        value={value}
        maximum={total}
        change={tally < 1 ? score.delta : 0}
      />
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
  // The signed amount lasts for the whole beat of the lamps, even with motion reduced.
  const change = recap.progress < 1 ? delta : 0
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
        <Meter name={name} value={shownIq(player, progress)} maximum={recap.maximum} change={change} />
        {count > 1 && (
          <span className="iq-count">
            <CutType>{'×' + count}</CutType>
          </span>
        )}
      </div>
    </div>
  )
}

export function IqMeters({ recap, game }: Props) {
  useIqSounds(recap.humans, recap.progress, game.paused)
  const { humans, stage, label } = recap
  const { reign, number, genieName, hearts, cue } = game
  const progress = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : recap.progress
  const status = humans
    .filter((p) => p.delta)
    .map(
      (p) =>
        p.name +
        (p.count > 1 ? ' ×' + p.count : '') +
        ' ' +
        (recap.progress === 1 ? p.current : signed(p.delta)) +
        ' IQ',
    )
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
              <Ticket key={player.id} recap={recap} player={player} progress={progress} />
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
          <span role="img" aria-label={hearts + ' of ' + genieHearts + ' hearts'}>
            {Array.from({ length: genieHearts }, (_, i) => (
              <Heart key={i} aria-hidden="true" fill={i < hearts ? 'currentColor' : 'none'} />
            ))}
          </span>
          <span>
            <CutType>Next</CutType> <ArrowRight aria-hidden="true" /> <CutType>Wishes</CutType>
          </span>
        </footer>
      </div>
    </section>
  )
}
