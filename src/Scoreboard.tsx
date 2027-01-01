import { useState } from 'react'
import { Scrap } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { Jumbotron } from './Jumbotron'
import { StatIcon } from './StatIcon'
import './scoreboard.css'

export function Scoreboard({ game: g }: { game: MatchView }) {
  // The pendulum keeps settling after the return flight ends.
  const [hoisted] = useState(g.cue?.kind === 'return')
  const format = isShowdown(g.phase) ? 'Genie showdown' : 'Reign ' + g.reign
  const status = isReady(g.phase)
    ? g.ready.size + '/' + g.players.length + ' players ready'
    : g.phase === 'reveal'
      ? 'Wishes granted'
      : g.phase === 'handoff'
        ? 'New Genie'
        : Array.from(g.locks.values()).filter(Boolean).length + '/' + g.locks.size + ' locked in'
  return (
    <aside className="scores" data-hoisted={hoisted || undefined}>
      <Jumbotron
        format={format}
        status={status}
        round={isShowdown(g.phase) ? undefined : g.number}
        hearts={g.hearts}
        heads={g.players.filter((p) => p.hasOrangeHead).length}
        humans={g.players.length - 1}
      />
      <div className="roster">
        {g.players.map((p) => {
          const ready = isReady(g.phase) ? g.ready.has(p.id) : g.locks.get(p.id)
          return (
            <div className="statblock" key={p.id} data-muted={ready === false || undefined}>
              {p.id === g.genie ? (
                <Scrap kind="genie" label="Genie" />
              ) : (
                <Scrap kind="human" face={p.face} label={p.hasOrangeHead ? 'Orange head' : 'Human'} />
              )}
              <div className="who">
                <b>{p.name}</b>
                {ready !== undefined && (
                  <span className="read-title">
                    {isReady(g.phase) ? (ready ? 'Ready' : 'Not ready') : ready ? 'Locked in' : 'Choosing'}
                  </span>
                )}
              </div>
              <div className="stats">
                {p.id === g.genie ? (
                  <b className="royal">Genie</b>
                ) : (
                  <>
                    <StatIcon stat="iq" /> <b>{p.iq} IQ</b>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
