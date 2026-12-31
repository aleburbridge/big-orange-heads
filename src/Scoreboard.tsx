import { Check, Clock3 } from 'lucide-react'
import { useState } from 'react'
import { Scrap } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { Jumbotron } from './Jumbotron'
import './scoreboard.css'

export function Scoreboard({ game: g }: { game: MatchView }) {
  // The pendulum keeps settling after the return flight ends.
  const [hoisted] = useState(g.cue?.kind === 'return')
  const format = isShowdown(g.phase)
    ? 'Genie showdown'
    : g.target === 1
      ? 'Single round'
      : 'Best of ' + (2 * g.target - 1)
  const status = isReady(g.phase)
    ? g.ready.size + '/' + g.players.length + ' players ready'
    : Array.from(g.locks.values()).filter(Boolean).length + '/' + g.locks.size + ' locked in'
  return (
    <aside className="scores" data-hoisted={hoisted || undefined}>
      <Jumbotron
        format={format}
        status={status}
        round={isShowdown(g.phase) ? undefined : g.number}
        genieWins={g.genieWins}
        humanWins={g.humanWins}
        humanity={g.humanity}
        genieousness={g.genieousness}
      />
      <div className="roster">
        {g.players.map((p, i) => {
          const ready = isReady(g.phase) ? g.ready.has(p.id) : g.locks.get(p.id)
          return (
            <div className={'statblock' + (p.id === g.genie ? ' genie' : '')} key={p.id}>
              <div className="who">
                <span className="player-num">{i + 1}</span>
                <b>{p.name}</b>
                {p.id === g.popupOwner && (
                  <span className="popup-flag" role="img" aria-label={p.name + ', check your phone'}>
                    !
                  </span>
                )}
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
    </aside>
  )
}
