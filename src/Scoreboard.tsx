import { Check, Clock3, Crown } from 'lucide-react'
import { Scrap } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { DotType } from './DotType'
import './scoreboard.css'

export function Scoreboard({ game: g, readySeats }: { game: MatchView; readySeats: ReadonlySet<string> }) {
  return (
    <aside className="scores">
      <header>
        {isShowdown(g.phase) ? (
          <div className="showdown-sign">
            <DotType>Genie</DotType>
            <DotType>Showdown</DotType>
          </div>
        ) : (
          <div className="line-score">
            <DotType>Genie</DotType>
            <DotType>{g.genieWins}</DotType>
            <DotType>Humans</DotType>
            <DotType>{g.humanWins}</DotType>
          </div>
        )}
        <div className="meters">
          <DotType>Humanity</DotType>
          <DotType>{g.humanity}</DotType>
          <DotType>Genieousness</DotType>
          <DotType>{g.genieousness + '/100'}</DotType>
        </div>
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
