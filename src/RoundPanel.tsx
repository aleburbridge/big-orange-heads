import { useEffect } from 'react'
import { countdownBeep } from './hostAudio'
import { HashBrown } from './HashBrown'
import { Gem } from 'lucide-react'
import { CutType } from './Lettering'
import type { RoundCue } from './messages'
import './round-panel.css'

export function RoundPanel({ cue, phone = false, ball }: { cue: RoundCue; phone?: boolean; ball?: number }) {
  const count = cue.kind === 'countdown' ? cue.count : 0
  useEffect(() => {
    if (!phone && count) countdownBeep(count)
  }, [phone, count])
  if (!phone && cue.kind === 'enter') return null
  return (
    <div className={'round-panel cue-' + cue.kind} role="status">
      {cue.kind === 'countdown' && ball && <strong className="ball-number">You're ball {ball}</strong>}
      {cue.kind === 'countdown' ? (
        <div className="round-count" key={cue.count}>
          <CutType stock="sky">{String(cue.count)}</CutType>
        </div>
      ) : (
        <div className="round-banner">
          {'winner' in cue && (cue.side === 'humans' ? <HashBrown /> : <Gem aria-hidden="true" />)}
          <strong>{'winner' in cue ? cue.winner : 'Get ready'}</strong>
        </div>
      )}
    </div>
  )
}
