import { useId } from 'react'
import { showdownThreshold } from './progressionRules'
import { DotType } from './DotType'
import './jumbotron.css'

type Display = {
  format: string
  status: string
  round?: number
  genieWins: number
  humanWins: number
  humanity: number
  genieousness: number
}

// These paths are drawn for the left panel. Only the metalwork flips on the return.
const outline = 'M6 44 H17 C89 5 357 -10 475 35 V305 H64 L6 44Z'

function Team({
  x,
  team,
  wins,
  meter,
  value,
}: {
  x: number
  team: string
  wins?: number
  meter: string
  value: string | number
}) {
  return (
    <g className="score-side" transform={'translate(' + x + ' 0)'}>
      <g className="team-panel">
        <rect x="-57" y="124" width="114" height="33" fill="#f7f4ea" />
        <text y="153">{team}</text>
        {wins !== undefined && (
          <DotType y={165} height={52} width={100}>
            {wins}
          </DotType>
        )}
      </g>
      <g className="meter-panel">
        <text y="248">{meter}</text>
        <DotType y={259} height={28} width={140}>
          {value}
        </DotType>
      </g>
    </g>
  )
}

function Readout({ format, status, round, genieWins, humanWins, humanity, genieousness }: Display) {
  return (
    <>
      <g className="score-message" transform="translate(240 0)">
        <DotType y={55} height={24} width={390}>
          {format}
        </DotType>
        <DotType y={86} height={24} width={388}>
          {status}
        </DotType>
      </g>
      <Team
        x={106}
        team="Genie"
        wins={round === undefined ? undefined : genieWins}
        meter="Humanity"
        value={humanity}
      />
      <Team
        x={386}
        team="Humans"
        wins={round === undefined ? undefined : humanWins}
        meter="Genieousness"
        value={genieousness + '/' + showdownThreshold}
      />
      {round !== undefined && (
        <g className="round-panel" transform="translate(246 0)">
          <DotType y={151} height={78} width={115}>
            {round}
          </DotType>
          <text y="266">Round</text>
        </g>
      )}
    </>
  )
}

// Each face is a stack of flat SVG cutouts. Reuse the lit artwork on the
// foreshortened face so there's only one live display and one accessible score.
export function Jumbotron(props: Display) {
  const id = useId()
  return (
    <header className="jumbotron">
      <div className="forum-rig">
        <div className="forum-rope" aria-hidden="true" />
        <div className="forum-face">
          <svg viewBox="0 0 480 360" className="forum-marquee" aria-hidden="true">
            <g id={id + '-sign'}>
              <path d="M130 288H481V358H130Z" fill="#19191b" stroke="#101012" strokeWidth="8" />
              <path d="M134 295V354H478V295" fill="none" stroke="#bbb9b3" strokeWidth="6" />
              <path d="M136 298H476V316H136Z" fill="#050505" />
              <text className="forum-sign" x="306" y="344">
                BIG ORANGE HEADS
              </text>
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="cabinet" aria-hidden="true">
            <defs>
              <pattern id={id + '-holes'} width="6" height="6" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="3" r="1.85" fill="#000" opacity=".55" />
              </pattern>
            </defs>
            <g id={id + '-case'}>
              <path d={outline} fill="#222224" stroke="#101011" strokeWidth="12" />
              <path d="M30 48H465V118H46Z M58 123H464V294H91Z" fill="#181819" />
              <path d="M30 48H465V118H46Z M58 123H464V294H91Z" fill={'url(#' + id + '-holes)'} />
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="fascia" aria-hidden="true">
            <g id={id + '-paint'}>
              <text className="forum-name" x="240" y="40">
                THE FORUM
              </text>
              <path
                d="M54 226H177 M315 226H458 M58 253H177 M315 253H458 M177 123V290 M315 123V290"
                stroke="#5d5b57"
                strokeWidth="2"
              />
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="readout">
            <g id={id + '-lights'}>
              <Readout {...props} />
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="rim" aria-hidden="true">
            <g id={id + '-trim'}>
              <path d={outline} fill="none" stroke="#868685" strokeWidth="9" />
              <path d={outline} fill="none" stroke="#d8d7d2" strokeWidth="2" />
              <path d="M63 304H476" stroke="#e7e5dc" strokeWidth="7" />
              <path d="M19 44H466 M76 298H466" stroke="#aaa" strokeWidth="3" strokeDasharray="3 24" />
            </g>
          </svg>
        </div>
        <div className="forum-face return" aria-hidden="true">
          <svg viewBox="0 0 480 360" className="forum-marquee">
            <use href={'#' + id + '-sign'} transform="translate(-132)" />
          </svg>
          <svg viewBox="0 0 480 360" className="cabinet">
            <use href={'#' + id + '-case'} transform="translate(480) scale(-1 1)" />
          </svg>
          <svg viewBox="0 0 480 360" className="fascia">
            <use href={'#' + id + '-paint'} transform="translate(-12)" />
          </svg>
          <svg viewBox="0 0 480 360" className="readout">
            <use href={'#' + id + '-lights'} transform="translate(-12)" />
          </svg>
          <svg viewBox="0 0 480 360" className="rim">
            <use href={'#' + id + '-trim'} transform="translate(480) scale(-1 1)" />
          </svg>
        </div>
      </div>
    </header>
  )
}
