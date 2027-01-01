import type { CSSProperties } from 'react'
import { ArrowRight } from 'lucide-react'
import { Scrap } from './common'
import { CutType } from './Lettering'
import type { IqRecap } from './views'
import './iqMeters.css'

export function IqMeters({ recap, returning }: { recap: IqRecap; returning: boolean }) {
  const { humans, maximum } = recap
  return (
    <section className={'round-panel iq-recap' + (returning ? ' cue-return' : '')} aria-label="Human IQ">
      <h1>
        <CutType stock="sky">Human IQ</CutType>
      </h1>
      <div className="iq-lineup" style={{ '--count': humans.length } as CSSProperties}>
        {humans.map(({ id, name, face, before, after }) => {
          const delta = after - before
          const change = delta ? (delta < 0 ? '−' : '+') + Math.abs(delta) + ' IQ' : 'No change'
          return (
            <div key={id} className="iq-seat">
              <div className="iq-ticket" data-change={delta < 0 ? 'loss' : delta > 0 ? 'gain' : 'same'}>
                <Scrap kind="human" face={face} />
                <strong className={Array.from(name).length > 10 ? 'long-name' : undefined}>{name}</strong>
                <div
                  className="iq-gauge"
                  role="meter"
                  aria-label={name + ' IQ'}
                  aria-valuemin={0}
                  aria-valuemax={maximum}
                  aria-valuenow={after}
                  aria-valuetext={before + ' to ' + after + ' IQ'}
                  style={{ '--before': before / maximum, '--after': after / maximum } as CSSProperties}
                >
                  <div className="iq-original" />
                  <div className="iq-fill" />
                </div>
                <div className="iq-scores" aria-hidden="true">
                  {before}
                  <ArrowRight />
                  {after}
                </div>
                <b>{change}</b>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
