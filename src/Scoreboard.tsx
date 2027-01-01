import { Check, Clock3, Heart } from 'lucide-react'
import { useState } from 'react'
import { Scrap } from './common'
import { isReady, isShowdown } from './messages'
import type { MatchView } from './views'
import { Jumbotron } from './Jumbotron'
import { StatIcon } from './StatIcon'
import './scoreboard.css'

export function Scoreboard({ game: g }: { game: MatchView }) {
  // Keep the outcome through the swing. Restored scores have no return cue.
  const [hoist] = useState(g.cue?.kind === 'return' ? g.cue : undefined)
  const format = isShowdown(g.phase) ? 'Genie showdown' : 'Reign ' + g.reign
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
        heads={g.players.filter((p) => p.hasOrangeHead).length}
        humans={g.players.length - 1}
      />
      <div className="roster">
        {g.players.map((p, i) => {
          const ready = isReady(g.phase) ? g.ready.has(p.id) : g.locks.get(p.id)
          return (
            <div className={'statblock' + (p.id === g.genie ? ' genie' : '')} key={p.id}>
              <div className="who">
                <span className="player-num">{i + 1}</span>
                <b>{p.name}</b>
                {p.id === g.genie ? (
                  <span className="royal">
                    <Scrap kind="genie" /> Genie
                  </span>
                ) : (
                  <>
                    <Scrap kind="human" label="Human" />
                    {p.hasOrangeHead && <Scrap kind="orange" label="Orange head" />}
                  </>
                )}
                {ready ? <Check className="check" /> : ready === false && <Clock3 />}
              </div>
              <div className="stats">
                {p.id === g.genie ? (
                  <span role="img" aria-label={g.hearts + ' of 3 hearts'}>
                    {[0, 1, 2].map((i) => (
                      <Heart key={i} aria-hidden="true" fill={i < g.hearts ? 'currentColor' : 'none'} />
                    ))}
                  </span>
                ) : (
                  <span>
                    <StatIcon stat="iq" /> <b>{p.iq} IQ</b>
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
