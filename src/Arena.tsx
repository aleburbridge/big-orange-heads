import { showdownTitle } from './showdown'
import { useEffect, useRef } from 'react'
import { CloudPalace } from './sky/CloudPalace'
import { Scoreboard } from './Scoreboard'
import { Crown, Flame, RotateCcw, House } from 'lucide-react'
import { CutType } from './Lettering'
import { Scrap, Sticker, Mascot, Countdown, sideName } from './common'
import type { MatchView } from './views'
import { isLive, isShowdown, isReady } from './messages'
import { games } from './catalog'
import './arena.css'

const cues: Record<string, { label: string; genie: string }> = {
  asyncChess: {
    label: 'Chess',
    genie: 'Black wins by taking the king or reaching the bottom.',
  },
  horseRace: { label: 'Horse Race', genie: '' },
  phoneThrow: { label: 'Throw', genie: 'The Genie gets extra height.' },
  dontSpill: { label: 'Liquid', genie: 'The Genie can tilt farther.' },
  punching: { label: 'Punch', genie: 'The Genie can land quicker, lighter jabs.' },
}
function Wheel({ game: g }: { game: MatchView }) {
  const ref = useRef<HTMLDivElement>(null)
  const ids = Object.keys(games)
  const step = 360 / ids.length
  const offset = 50 * Math.tan(((step / 2) * Math.PI) / 180)
  useEffect(() => {
    let frame: number
    const ms = g.spinSeconds * 1000
    const end = 360 * 5 - step * (ids.indexOf(g.game) + 0.5)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    function draw() {
      const t = still.matches ? 1 : Math.max(0, Math.min(1, 1 - (g.until - g.now()) / ms))
      if (ref.current) ref.current.style.transform = 'rotate(' + end * (1 - (1 - t) ** 3.5) + 'deg)'
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    function turn() {
      cancelAnimationFrame(frame)
      draw()
    }
    still.addEventListener('change', turn)
    draw()
    return () => {
      still.removeEventListener('change', turn)
      cancelAnimationFrame(frame)
    }
  }, [g])
  return (
    <div className="wheel-rig">
      <div className="pointer" />
      <div ref={ref} className="wheel">
        {ids.map((key, i) => (
          <div
            key={key}
            className="wedge"
            style={{
              transform: 'rotate(' + step * (i + 0.5) + 'deg)',
              clipPath: 'polygon(50% 100%,' + (50 - offset - 0.25) + '% 0,' + (50 + offset + 0.25) + '% 0)',
            }}
          >
            <b>
              <CutType>{cues[key]?.label ?? games[key].title}</CutType>
            </b>
            <Sticker game={key} />
          </div>
        ))}
      </div>
      <div className="wheel-eye" />
    </div>
  )
}
function Stage({ game: g }: { game: MatchView }) {
  const title = isShowdown(g.phase) ? showdownTitle : games[g.game].title
  const won = sideName(g.winner)
  const person = g.genieName
  const choice = g.locks.size > 0
  return (
    <div className={'stage stage-' + g.phase}>
      {g.phase === 'spin' && (
        <div className="draw">
          <div className="barker">
            <Mascot kind="palace" />
            <p>
              <Crown /> {person} is Genie
            </p>
          </div>
          <Wheel game={g} />
        </div>
      )}
      {isReady(g.phase) && (
        <>
          <div className="playbill" aria-hidden="true">
            {isShowdown(g.phase) ? (
              <>
                <Scrap kind="planet" />
                <Scrap kind="saturn" />
              </>
            ) : (
              <Sticker game={g.game} />
            )}
            <Scrap kind="hand" />
          </div>
          <div className="announcement">
            <h1>
              <CutType stock="sky">{title}</CutType>
            </h1>
            {isShowdown(g.phase) ? (
              <p>Last one standing becomes Genie.</p>
            ) : (
              games[g.game].instructions && <p>{games[g.game].instructions}</p>
            )}
            {isShowdown(g.phase) ? (
              <div className="advantage">
                <Crown /> {person} can drop metal balls.
              </div>
            ) : (
              cues[g.game]?.genie && (
                <div className="advantage">
                  <Crown /> {cues[g.game].genie}
                </div>
              )
            )}
            {g.modifier && (
              <b className="perk">
                <Flame /> {sideName(g.modifier.side)} · {g.modifier.label}
              </b>
            )}
            <strong>Tap “I’m ready” on your phone</strong>
          </div>
        </>
      )}
      {choice && (
        <>
          <Mascot kind={g.phase === 'vote' ? 'tiger' : g.phase === 'wish' ? 'oracle' : 'palace'} />
          <div className="announcement">
            <div className="timed-head">
              <span className="tag">
                {g.phase === 'vote'
                  ? title
                  : g.phase === 'relic'
                    ? won + ' won the set'
                    : won + ' won the round'}
              </span>
              <Countdown now={g.now} until={g.until} />
            </div>
            <h1>
              <CutType stock="sky">
                {g.phase === 'vote'
                  ? g.losingSide === 'genie'
                    ? 'Genie, pick a perk'
                    : 'Humans, vote!'
                  : g.phase === 'relic'
                    ? 'Claim a relic'
                    : g.phase === 'partner'
                      ? 'Choose a partner'
                      : 'Make a wish'}
              </CutType>
            </h1>
            {g.phase === 'partner' && <p>Partners stay together all game.</p>}
            {g.phase === 'wish' && g.summary && <p>{g.summary}</p>}
          </div>
        </>
      )}
      {g.phase === 'reveal' && (
        <>
          <div className="wishing-lamp" aria-hidden="true">
            <div className="genie-mist" />
            <div className="genie-lamp" />
          </div>
          <div className="announcement">
            <h1>
              <CutType stock="sky">Wishes granted</CutType>
            </h1>
            <div className="reveal">
              {g.reveal.map((entry, i) => (
                <div key={i} style={{ animationDelay: i * 35 + 'ms' }}>
                  <b>{entry.name}</b>
                  <span>{entry.cards.join(' + ')}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      {g.phase === 'handoff' && (
        <>
          <Mascot kind="palace" />
          <div className="announcement">
            <span className="tag">
              <Crown /> New Genie
            </span>
            <h1>{person}</h1>
          </div>
        </>
      )}
    </div>
  )
}

export function Arena({
  game: g,
  readySeats,
  start,
  lobby,
  canStart,
}: {
  game: MatchView
  readySeats: ReadonlySet<string>
  start: () => void
  lobby: () => void
  canStart: boolean
}) {
  if (g.phase === 'victory')
    return (
      <CloudPalace movable={false}>
        <div className="victory">
          <Mascot kind="palace" />
          <div>
            <h1>
              {g.genieName} <CutType stock="sky">wins!</CutType>
            </h1>

            <div className="replay">
              <button className="action" disabled={!canStart} onClick={start}>
                <RotateCcw /> Rematch
              </button>
              <button className="action secondary" onClick={lobby}>
                <House /> Lobby
              </button>
            </div>
          </div>
        </div>
      </CloudPalace>
    )
  return (
    <>
      {!isLive(g.phase) && (
        <CloudPalace movable={isReady(g.phase) && !g.paused}>
          <Stage key={g.phase} game={g} />
          {(isReady(g.phase) || g.locks.size > 0) && <Scoreboard game={g} readySeats={readySeats} />}
        </CloudPalace>
      )}
      {g.paused && (
        <div className="paused">
          <div className="paper stamp">
            <h2>
              <CutType>Game paused</CutType>
            </h2>
            <p>Waiting for {g.waiting.map((p) => p.name).join(', ')}</p>
            <p>Reopen your tab or scan the code in Connections.</p>
          </div>
        </div>
      )}
    </>
  )
}
