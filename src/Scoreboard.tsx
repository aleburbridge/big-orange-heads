import { Check, Clock3, Crown } from 'lucide-react'
import { Scrap } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { DotType } from './DotType'
import './scoreboard.css'

function Side({
  team,
  wins,
  meter,
  value,
}: {
  team: string
  wins?: number
  meter: string
  value: string | number
}) {
  return (
    <div className="score-side">
      <div className="team-panel">
        <span>{team}</span>
        {wins !== undefined && <DotType>{wins}</DotType>}
      </div>
      <div className="meter-panel">
        <span>{meter}</span>
        <DotType>{value}</DotType>
      </div>
    </div>
  )
}

export function Scoreboard({ game: g, readySeats }: { game: MatchView; readySeats: ReadonlySet<string> }) {
  const format = isShowdown(g.phase)
    ? 'Genie showdown'
    : g.target === 1
      ? 'Single round'
      : 'Best of ' + (2 * g.target - 1)
  const status = isReady(g.phase)
    ? readySeats.size + '/' + g.players.length + ' players ready'
    : Array.from(g.locks.values()).filter(Boolean).length + '/' + g.locks.size + ' locked in'
  return (
    <aside className="scores">
      <header>
        <div className="score-emblem" aria-hidden="true" />
        <Side
          team="Genie"
          wins={isShowdown(g.phase) ? undefined : g.genieWins}
          meter="Humanity"
          value={g.humanity}
        />
        <div className="score-message">
          <DotType>{format}</DotType>
          <DotType>{status}</DotType>
        </div>
        <Side
          team="Humans"
          wins={isShowdown(g.phase) ? undefined : g.humanWins}
          meter="Genieousness"
          value={g.genieousness + '/100'}
        />
        <div className="score-emblem" aria-hidden="true" />
      </header>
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
    </aside>
  )
}
