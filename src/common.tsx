import { faceStyle, type Face } from './human'
import type { Mask, Mood } from './genie/selection'
import { stepGenieMotion } from './genie/timing'
import { GenieTrails } from './genie/GenieTrails'
import { minigames } from './catalog'
import { SnowToss } from './arcade/penguins/SnowToss'
import { applySilks } from './arcade/raceSilks'
import { GenieArt } from './GenieArt'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react'
import { X } from 'lucide-react'
import './scraps.css'
import { CutType } from './Lettering'

// Capture on the play surface so imperatively mounted controls and the demo
// phone get the same behavior. Leave normal taps and pointer capture alone.
function preventBrowserAction(event: SyntheticEvent) {
  const target = event.target as Element
  if (!target.closest('input, textarea, select, [contenteditable]')) event.preventDefault()
}

export const showdownLabel = 'Genie showdown'

export const playSurface = {
  'data-play-surface': true,
  onContextMenuCapture: preventBrowserAction,
  onDragStartCapture: preventBrowserAction,
  onAuxClickCapture: preventBrowserAction,
  onMouseDownCapture(event: MouseEvent) {
    // Middle-button autoscroll can start before auxclick.
    if (event.button !== 0) preventBrowserAction(event)
  },
}

export function IqText({ value }: { value: number }) {
  const score = Math.max(0, Math.min(100, value))
  // Keep the midpoint amber and the lettering dark enough for the paper.
  const hue = score <= 50 ? score * 0.8 : 40 + (score - 50) * 2
  return <b style={{ color: `hsl(${hue} 85% 25%)` }}>{value} IQ</b>
}

export function Scrap({
  kind,
  label,
  face,
}: {
  face?: Face
  kind:
    | 'genie'
    | 'orange'
    | 'hand'
    | 'point'
    | 'peel'
    | 'human'
    | 'horse'
    | 'chess'
    | 'eye'
    | 'lamp'
    | 'coin'
    | 'planet'
    | 'saturn'
    | 'dragon'
  label?: string
}) {
  return (
    <span
      className={'scrap scrap-' + kind}
      style={faceStyle(face)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  )
}

export function Mascot({
  kind,
  mask,
  mood,
  face,
  followMouse,
  spin,
}: {
  kind: 'tiger' | 'palace' | 'wish' | 'handoff'
  mask?: Mask
  mood?: Mood
  face?: Face
  followMouse?: boolean
  spin?: number
}) {
  const genie = kind !== 'tiger'
  return (
    <div
      className={'mascot spirit-' + kind}
      onAnimationStart={genie ? stepGenieMotion : undefined}
      aria-hidden="true"
    >
      <div className="genie-scene">
        <GenieArt part="lamp" />
        <GenieArt part="smoke" mask={mask} />
        {kind === 'wish' && <GenieTrails mask={mask} />}
        <div className="genie-portrait">
          {genie && <GenieArt part="face" mask={mask} mood={mood} followMouse={followMouse} spin={spin} />}
          {kind === 'handoff' && <span className="incoming-player" style={faceStyle(face)} />}
        </div>
        {genie && (
          <div className="genie-orbit">
            {(kind === 'palace' || kind === 'handoff') && (
              <>
                <span className="orbit-butterfly" />
                <span className="orbit-butterfly" />
                <Star />
                <Star />
              </>
            )}
            {kind === 'wish' &&
              ['left', 'right'].map((side) => (
                <span className="wish-hand" key={side}>
                  <GenieArt part="palm" mask={mask} />
                  <span className="cuff" />
                </span>
              ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function Star({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={'cut-star ' + className} />
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="sheet">
        <header>
          <h2>
            <CutType>{title}</CutType>
          </h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Countdown({ now, until, paused }: { now: () => number; until: number; paused: boolean }) {
  const [, tick] = useState(0)
  const secs = Math.max(0, Math.ceil((until - now()) / 1000))
  useEffect(() => {
    if (!secs || paused) return
    // Recheck the match clock after each tick or snapshot, including a late wakeup.
    const next = until - (secs - 1) * 1000
    const timer = setTimeout(() => tick((n) => n + 1), Math.ceil(next - now()))
    return () => clearTimeout(timer)
  })
  return <span className={'time' + (secs <= 5 ? ' urgent' : '')}>{secs}s</span>
}

export const sideName = (winner?: string) => (winner === 'genie' ? 'Genie' : 'Humans')

export function Sticker({ game: id, mask }: { game: string; mask?: Mask }) {
  const { sticker } = minigames[id].ready
  const game = sticker === 'ball' ? 'showdown' : id
  return (
    <div
      ref={sticker === 'silks' ? applySilks : undefined}
      aria-hidden="true"
      className={'sticker sticker-' + game}
      onAnimationStart={stepGenieMotion}
    >
      <span className="prop">{sticker === 'silks' && <span className="hat" />}</span>
      {sticker === 'snow' ? (
        <SnowToss mask={mask} />
      ) : sticker === 'gesture' || sticker === 'ball' ? (
        <span className="gesture" />
      ) : null}
      {sticker === 'ball' && <span className="ball" />}
    </div>
  )
}
