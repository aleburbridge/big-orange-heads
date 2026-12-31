import { showdownTitle } from './showdown'
import { useEffect, useRef } from 'react'
import { Check, Clock3, Crown, Flame, RotateCcw, House, Medal } from 'lucide-react'
import { CutType } from './Lettering'
import { Scrap, Sticker, Mascot, Countdown, sideName } from './common'
import type { MatchView } from './views'
import { isLive, isShowdown, isReady } from './messages'
import { games } from './catalog'
import './arena.css'

const cues: Record<string, { label: string; genie: string }> = {
  asyncChess: { label: 'Chess', genie: 'White has a full army against eight pawns.' },
  horseRace: { label: 'Horse Race', genie: 'The Genie starts ahead of the field.' },
  phoneThrow: { label: 'Throw', genie: 'The Genie launches higher.' },
  dontSpill: { label: 'Liquid', genie: 'The Genie can tilt further before spilling.' },
  punching: { label: 'Punch', genie: 'The Genie recovers faster and can jab more lightly.' },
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
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (ref.current) ref.current.style.transform = 'rotate(' + end + 'deg)'
      return
    }
    function draw() {
      const t = Math.max(0, Math.min(1, 1 - (g.until - g.now()) / ms))
      if (ref.current) ref.current.style.transform = 'rotate(' + end * (1 - (1 - t) ** 3.5) + 'deg)'
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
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
function Stage({ game: g, readySeats }: { game: MatchView; readySeats: ReadonlySet<string> }) {
  const title = isShowdown(g.phase) ? showdownTitle : games[g.game].title
  const won = sideName(g.winner)
  const person = g.genieName
  const choice = g.locks.size > 0
  const confirmed = Array.from(g.locks.values()).filter(Boolean).length
  return (
    <div className={'stage stage-' + g.phase}>
      {g.phase === 'spin' && (
        <>
          <div className="announcement">
            <span className="tag">Up next</span>
            <h1>
              <CutType stock="sky">Spin the wheel!</CutType>
            </h1>
            <p>{person + (g.set === 1 ? ' is the first Genie.' : ' is the Genie.')}</p>
          </div>
          <Wheel game={g} />
        </>
      )}
      {isReady(g.phase) && (
        <>
          {isShowdown(g.phase) ? (
            <span className="tag">
              <Crown /> Genie Showdown
            </span>
          ) : (
            <Sticker game={g.game} />
          )}
          <span className="tag">
            {readySeats.size}/{g.players.length} players ready
          </span>
          <h1>
            <CutType stock="sky">{title}</CutType>
          </h1>
          <p>
            {isShowdown(g.phase)
              ? 'Stay on the shrinking platform. The last human standing becomes Genie.'
              : games[g.game].instructions}
          </p>
          {isShowdown(g.phase) ? (
            <div className="advantage">{person} plays Pachinko and drops metal balls.</div>
          ) : (
            cues[g.game] && (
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
          <strong>Press “I’m ready” on your controller</strong>
          {g.number === 1 && (
            <p className="objective">{person} wins as Genie when every human has an orange head.</p>
          )}
        </>
      )}
      {choice && (
        <>
          <Mascot kind={g.phase === 'vote' ? 'tiger' : g.phase === 'wish' ? 'oracle' : 'palace'} />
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
          <p>
            {g.phase === 'vote'
              ? games[g.game].instructions
              : g.phase === 'relic'
                ? 'Pick a personal relic before the next Genie is chosen.'
                : g.phase === 'partner'
                  ? 'Pick a partner on your controller. Your choice lasts the whole match.'
                  : g.summary || 'Winners, choose your wishes.'}
          </p>
          <strong>
            {confirmed} of {g.locks.size} locked in
          </strong>
        </>
      )}
      {g.phase === 'reveal' && (
        <>
          {g.reveal.length <= 4 && (
            <div className="wishing-lamp" aria-hidden="true">
              <div className="genie-mist" />
              <div className="genie-lamp" />
            </div>
          )}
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
        </>
      )}
      {g.phase === 'handoff' && (
        <>
          <span className="tag">Crownfall champion</span>
          <Mascot kind="palace" />
          <h1>{person}</h1>
          <p>Takes over as Genie</p>
        </>
      )}
    </div>
  )
}

function Scores({ game: g, readySeats }: { game: MatchView; readySeats: ReadonlySet<string> }) {
  return (
    <aside className="scores">
      {isShowdown(g.phase) ? (
        <header>
          <span>Genie Showdown</span>
          <Crown />
        </header>
      ) : (
        <header>
          <span>
            Genie <b>{g.genieWins}</b>
          </span>
          <i>{g.phase === 'spin' ? 'New set' : g.target === 1 ? 'One round' : 'First to ' + g.target}</i>
          <span>
            <b>{g.humanWins}</b> Humans
          </span>
        </header>
      )}
      <div className="progress-meters">
        <span>
          Humanity <b>{g.humanity}</b>
        </span>
        <span>
          Genieousness <b>{g.genieousness}/100</b>
        </span>
      </div>
      <div className="roster">
        {g.players.map((p, i) => {
          const ready = isReady(g.phase) ? readySeats.has(p.id) : g.locks.get(p.id)
          return (
            <div className={'statblock' + (p.id === g.genie ? ' genie' : '')} key={p.id}>
              <div className="who">
                <span className="player-num">{i + 1}</span>
                <b>{p.name}</b>
                {p.id === g.genie ? (
                  <span className="royal">
                    <Scrap kind="genie" /> Genie
                  </span>
                ) : p.hasOrangeHead ? (
                  <Scrap kind="orange" label="Orange head" />
                ) : null}
                {ready ? <Check className="check" /> : ready === false && <Clock3 />}
              </div>
              <div className="stats">
                {(
                  [
                    ['IQ', 'iq'],
                    ['STR', 'strength'],
                    ['Gold', 'gold'],
                    ['Pious', 'piousness'],
                    ['Love', 'love'],
                    ['Respect', 'respect'],
                    ['Luck', 'luck'],
                  ] as const
                ).map(([label, key]) => (
                  <span key={key} title={key}>
                    {label} <b>{p.stats[key]}</b>
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {g.phase === 'playing' && g.players.length <= 4 && (
        <div className="round-note">
          {cues[g.game] && (
            <p>
              <Crown /> {cues[g.game].genie}
            </p>
          )}
          {g.modifier && (
            <p>
              <Flame /> {sideName(g.modifier.side)} · {g.modifier.label}
            </p>
          )}
        </div>
      )}
    </aside>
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
      <div className="victory">
        <Mascot kind="palace" />
        <div>
          <span className="tag">
            <Medal /> Winning Genie
          </span>
          <h1>
            {g.genieName} <CutType stock="sky">wins!</CutType>
          </h1>
          <p>Every human has a big orange head.</p>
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
    )
  return (
    <>
      {!isLive(g.phase) && <Stage game={g} readySeats={readySeats} />}
      <Scores game={g} readySeats={readySeats} />
      {g.paused && (
        <div className="paused">
          <div className="paper stamp">
            <h2>
              <CutType>Game paused</CutType>
            </h2>
            <p>Waiting for {g.waiting.map((p) => p.name).join(', ')} to reconnect.</p>
            <p>Reopen the original tab or scan again from Connections to rejoin.</p>
          </div>
        </div>
      )}
    </>
  )
}
