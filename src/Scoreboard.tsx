import { useState } from 'react'
import { IqText, Scrap, showdownLabel } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { Jumbotron } from './Jumbotron'
import './scoreboard.css'

export function Scoreboard({ game: g }: { game: MatchView }) {
  // Keep the outcome through the swing. Restored scores have no return cue.
  const [hoist] = useState(g.cue?.kind === 'return' ? g.cue : undefined)
  const humans = g.players.filter((p) => p.id !== g.genie)
  const averageIq = Math.round(humans.reduce((sum, p) => sum + p.iq, 0) / humans.length)
  const format = isShowdown(g.phase) ? showdownLabel : 'Reign ' + g.reign
  const status = isReady(g.phase)
    ? g.ready.size + '/' + g.players.length + ' ready'
    : g.phase === 'reveal'
      ? 'Wishes granted'
      : g.phase === 'handoff'
        ? 'New Genie'
        : Array.from(g.locks.values()).filter(Boolean).length + '/' + g.locks.size + ' locked in'
  return (
    <aside className="scores" data-hoisted={hoist && true}>
      <Jumbotron
        format={format}
        status={status}
        round={isShowdown(g.phase) ? undefined : g.number}
        hearts={g.hearts}
        lostHeart={hoist?.side === 'humans'}
        averageIq={averageIq}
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
                {p.id === g.genie ? <b className="royal">Genie</b> : <IqText value={p.iq} />}
                <b className="genieousness">{p.genieousness} Genieousness</b>
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
