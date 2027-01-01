import type { CSSProperties } from 'react'
import { CutType } from './Lettering'
import { Scrap } from './common'
import type { MatchView } from './views'
import './headReveal.css'

type Props = { players: NonNullable<MatchView['newHeads']>; paused: boolean }

export function HeadReveal({ players, paused }: Props) {
  const count = players.length
  return (
    <section
      className="head-reveal"
      role="status"
      data-paused={paused || undefined}
      style={
        {
          '--columns': count > 4 ? Math.ceil(count / 2) : count,
          '--narrow': Math.min(count, 2),
        } as CSSProperties
      }
    >
      <div className="sky-print" aria-hidden="true" />
      <div className="head-rays" aria-hidden="true" />
      <div className="head-stars" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <h1>
        <CutType stock="sky">{count === 1 ? 'Big Orange Head!!!' : 'Big Orange Heads!!!'}</CutType>
      </h1>
      <div className="head-cast">
        {players.map(({ id, name, face }, i) => (
          <div className="head-player" key={id} style={{ '--delay': i * 95 + 'ms' } as CSSProperties}>
            <div className="head-suit" />
            <div className="head-flip">
              <Scrap kind="human" face={face} />
              <Scrap kind="orange" />
            </div>
            <strong style={{ '--letters': Math.max(8, Array.from(name).length) } as CSSProperties}>
              {name}
            </strong>
          </div>
        ))}
      </div>
    </section>
  )
}
