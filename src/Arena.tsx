import { useEffect, useRef } from 'react'
import { Check, Clock3, Crown, Flame, RotateCcw, House, Medal } from 'lucide-react'
import { CutType } from './Lettering'
import { Scrap, Sticker, Mascot, Countdown, sideName } from './common'
import type { MatchView } from './views'
import { games } from './catalog'
import './arena.css'

const cues: Record<string, { label: string; genie: string }> = {
  asyncChess: { label: 'Chess', genie: 'White has a full army against eight pawns.' },
  horseRace: { label: 'Horse Race', genie: 'The Genie starts ahead of the field.' },
  pachinko: { label: 'Pachinko', genie: 'The Genie starts with bonus points.' },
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
  const title = games[g.game].title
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
            <p>
              {g.winner
                ? sideName(g.losingSide) +
                  ' ' +
                  (g.losingSide === 'genie' ? 'picks' : 'vote on') +
                  ' the next perk.'
                : person + ' is the first Genie.'}
            </p>
          </div>
          <Wheel game={g} />
        </>
      )}
      {g.phase === 'ready' && (
        <>
          <Sticker game={g.game} />
          <span className="tag">
            {readySeats.size}/{g.players.length} players ready
          </span>
          <h1>
            <CutType stock="sky">{title}</CutType>
          </h1>
          <p>{games[g.game].instructions}</p>
          {cues[g.game] && (
            <div className="advantage">
              <Crown /> {cues[g.game].genie}
            </div>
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
          <span className="tag">
            {won} won set {g.set}
          </span>
          <Mascot kind="palace" />
          <h1>{person}</h1>
          <p>
            {g.previousGenie === g.genie ? 'Keeps the crown' : 'Takes over as Genie'} · Next up, {title}
          </p>
        </>
      )}
    </div>
  )
}

function Scores({ game: g, readySeats }: { game: MatchView; readySeats: ReadonlySet<string> }) {
  return (
    <aside className="scores">
      <header>
        <span>
          Genie <b>{g.genieWins}</b>
        </span>
        <i>First to 3</i>
        <span>
          <b>{g.humanWins}</b> Humans
        </span>
      </header>
      <div className="roster">
        {g.players.map((p, i) => {
          const ready = g.phase === 'ready' ? readySeats.has(p.id) : g.locks.get(p.id)
          return (
            <div className={'statblock' + (p.id === g.genie ? ' genie' : '')} key={p.id}>
              <div className="who">
                <span className="player-num">{i + 1}</span>
                <b>{p.name}</b>
                {p.id === g.genie ? (
                  <span className="royal">
                    <Crown /> Genie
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
                    ['Genieousness', 'genieousness'],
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
  lobbyLabel = 'Lobby',
  canStart,
}: {
  game: MatchView
  readySeats: ReadonlySet<string>
  start: () => void
  lobby: () => void
  lobbyLabel?: string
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
              <House /> {lobbyLabel}
            </button>
          </div>
        </div>
      </div>
    )
  return (
    <>
      {g.phase !== 'playing' && <Stage game={g} readySeats={readySeats} />}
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
