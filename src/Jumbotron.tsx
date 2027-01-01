import { useId, type ReactNode } from 'react'
import { DotHearts, DotType, lampWidth, pitch } from './DotType'
import './jumbotron.css'

type Display = {
  format: string
  status: string
  round?: number
  hearts: number
  lostHeart: boolean
  heads: number
  humans: number
}

// These paths are drawn for the left panel. Only the metalwork flips on the return.
const outline = 'M6 44 H17 C89 5 357 -10 475 35 V305 H64 L6 44Z'

// The cabinets taper in opposite directions. Keep the perforations and all
// readouts on one grid centered on the round counter.
const center = 264
const middle = 207
const messageCenter = center - 2 * pitch
const mirrorOffset = (x: number) => 'translate(' + (480 - 2 * x) + ')'
const panels = 'M30 48H465V130H48Z M49 135H465V238H72Z'
const labelBaseline = 272

function Team({ x, team, meter, children }: { x: number; team: string; meter: string; children: ReactNode }) {
  return (
    <g className="score-side" transform={'translate(' + x + ' 0)'}>
      <g className="team-panel">
        <rect x="-57" y="137" width="114" height="33" fill="#f7f4ea" />
        <text y="166">{team}</text>
        <g transform={'translate(0 ' + middle + ')'}>{children}</g>
      </g>
      <g className="meter-panel">
        <text y={labelBaseline}>{meter}</text>
      </g>
    </g>
  )
}

function Readout({ round, hearts, lostHeart, heads, humans }: Display) {
  return (
    <>
      <Team x={center - 18 * pitch} team="Genie" meter="Hearts">
        <DotHearts hearts={hearts} lostHeart={lostHeart} />
      </Team>
      <Team x={center + 18 * pitch} team="Humans" meter="Heads">
        <DotType>{heads + '/' + humans}</DotType>
      </Team>
      <g className="round-panel" transform={'translate(' + center + ')'}>
        <g transform={'translate(0 ' + (middle - 3 * pitch) + ')'}>
          <DotType>{round ?? 'VS'}</DotType>
        </g>
        {round !== undefined && <text y={labelBaseline}>Round</text>}
      </g>
    </>
  )
}

// Each face is a stack of flat SVG cutouts. Reuse the lit artwork on the
// foreshortened face so there's only one live display and one accessible score.
export function Jumbotron(props: Display) {
  const id = useId()
  const { format, status, round, hearts, heads, humans } = props
  const score = [format, status, round, hearts, heads, humans].join('/')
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
              <pattern
                id={id + '-holes'}
                x={center - pitch / 2}
                y={middle - pitch / 2}
                width={pitch}
                height={pitch}
                patternUnits="userSpaceOnUse"
              >
                <circle cx={pitch / 2} cy={pitch / 2} r={(pitch * lampWidth) / 2} fill="#000" opacity=".55" />
              </pattern>
            </defs>
            <g id={id + '-case'}>
              <path d={outline} fill="#222224" stroke="#101011" strokeWidth="12" />
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="fascia" aria-hidden="true">
            <text id={id + '-name'} className="forum-name" x="240" y="40">
              THE FORUM
            </text>
            <g id={id + '-paint'}>
              <path d={panels} fill="#181819" />
              <path d={panels} fill={'url(#' + id + '-holes)'} />
              <path d="M72 238H465 M83 288H465 M209 135V288 M319 135V288" stroke="#5d5b57" strokeWidth="2" />
            </g>
          </svg>
          <svg viewBox="0 0 480 360" className="readout">
            <g id={id + '-message'} className="score-message" transform={'translate(' + messageCenter + ')'}>
              <g transform={'translate(0 ' + (middle - 20 * pitch) + ')'}>
                <DotType message>{format}</DotType>
              </g>
              <g transform={'translate(0 ' + (middle - 14 * pitch) + ')'}>
                <DotType message>{status}</DotType>
              </g>
            </g>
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
              <path key={score} className="forum-flash" d={outline} fill="none" />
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
            <use href={'#' + id + '-name'} />
            <use href={'#' + id + '-paint'} transform="translate(480) scale(-1 1)" />
          </svg>
          <svg viewBox="0 0 480 360" className="readout">
            <use href={'#' + id + '-message'} transform={mirrorOffset(messageCenter)} />
            <use href={'#' + id + '-lights'} transform={mirrorOffset(center)} />
          </svg>
          <svg viewBox="0 0 480 360" className="rim">
            <use href={'#' + id + '-trim'} transform="translate(480) scale(-1 1)" />
          </svg>
        </div>
      </div>
    </header>
  )
}
