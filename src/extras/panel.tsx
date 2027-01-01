import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pointer as Touch, X } from 'lucide-react'
import type { BonusProps } from '../bonus'
import type { Options } from '../types'
import type { BonusView } from './host'
import { colors, type Challenge, type Gesture } from './challenges'
import { Scrap } from '../common'
import { CutType } from '../Lettering'
import './extras.css'

type Offer = NonNullable<BonusView['offer']>
type Play = (op: string, value?: number | Gesture, step?: number) => void
const titles: Record<Offer['kind'], string> = {
  dragon: 'Buy the dragon',
  betNow: 'Place a bet',
  simonSays: 'Simon Says',
  bopIt: 'Bop It',
  confusingColorTap: 'Match the word',
  popAllTheBubbles: 'Pop All the Bubbles',
}
const seconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000)) + 's'

export function BonusPanel(props: BonusProps) {
  if (!props.value) return null
  return <Feed {...props} view={props.value as BonusView} />
}
function Feed(props: BonusProps & { view: BonusView }) {
  const { view, paused } = props
  const { offer, notice } = view
  const [, redraw] = useState(0)
  const active = offer && 'challenge' in offer && !!offer.challenge
  const interval = !offer ? 0 : active ? 32 : 150
  useEffect(() => {
    if (paused || !interval) return
    const timer = setInterval(() => redraw((n) => n + 1), interval)
    return () => clearInterval(timer)
  }, [paused, interval])
  const time = props.now()
  return (
    <aside className="extra-feed" data-challenge={active || undefined}>
      {notice && (
        <div className="extra-notice" role="status">
          {notice.text}
        </div>
      )}
      {offer && <Popup key={offer.id} offer={offer} time={time} {...props} />}
    </aside>
  )
}

function blurb(offer: Offer, o: Options) {
  const p = o.popups
  switch (offer.kind) {
    case 'dragon':
      return `${o.balance.dragonPriceGold.toLocaleString()} gold for +${o.balance.dragonStrengthBonus} strength`
    case 'betNow':
      return `${offer.prediction.multiplier}× payout · ${offer.label}`
    case 'bopIt':
      return `${p.bopIt.actionCount} taps or swipes · ${p.bopIt.secondsPerAction}s each`
    case 'confusingColorTap':
      return `Ignore the ink · ${p.confusingColorTap.responseSeconds}s`
    case 'popAllTheBubbles':
      return `Pop ${p.popAllTheBubbles.count} bubbles · ${p.popAllTheBubbles.lifetimeSeconds}s each`
    case 'simonSays':
      return `Watch, then repeat ${p.simonSays.sequenceLength} colors`
  }
}

function Popup({
  offer,
  paused,
  view,
  options,
  send,
  time,
}: BonusProps & { offer: Offer; view: BonusView; time: number }) {
  const { kind } = offer
  const challenge = 'challenge' in offer ? offer.challenge : undefined
  const [open, setOpen] = useState(false)
  const title = titles[kind]
  const stamp = {
    dragon: 'dragon',
    betNow: 'coin',
    simonSays: 'eye',
    bopIt: 'hand',
    confusingColorTap: 'human',
    popAllTheBubbles: 'planet',
  } as const
  const play: Play = (op, value, step) => {
    if (!paused) send({ op, value, step, id: offer.id })
  }
  const dismiss = (
    <button
      className="extra-x"
      aria-label={'Decline ' + title}
      disabled={paused}
      onClick={() => play('decline')}
    >
      <X />
    </button>
  )
  const payout = kind === 'betNow' || kind === 'dragon' ? null : options.popups[kind].randomStatBonus
  if (!challenge && !open)
    return (
      <div className={'extra-banner extra-' + kind}>
        <button
          disabled={paused}
          className="extra-invite"
          onClick={() => (payout ? play('start') : setOpen(true))}
        >
          <Scrap kind={stamp[kind]} />
          <span className="extra-summary">
            <b>{title}</b>
            <small>{blurb(offer, options)}</small>
          </span>
          <span className="extra-tag">
            {payout ? 'Play +' + payout : 'View'}
            <small>{seconds(offer.until - time)}</small>
          </span>
        </button>
        {dismiss}
      </div>
    )

  const until = challenge?.until ?? offer.until
  const duration = challenge ? until - challenge.start : 1000 * options.popups.offerSeconds
  return (
    <section className={'extra-open extra-' + kind} aria-label={title}>
      <div className="extra-card">
        <header>
          <span>{payout ? '+' + payout + ' to one stat' : view.gold.toLocaleString() + ' gold'}</span>
          {challenge?.kind === 'simonSays' && time < challenge.start ? null : (
            <strong className={until - time <= 5000 ? 'urgent' : ''}>{seconds(until - time)}</strong>
          )}
          {dismiss}
        </header>
        <div className="extra-clock">
          <i style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, (until - time) / duration)) + ')' }} />
        </div>
        <h2>
          <CutType stock="sky">{title}</CutType>
        </h2>
        {challenge && (
          <ChallengeBoard key={String(paused)} game={challenge} time={time} o={options.popups} play={play} />
        )}
        {offer.kind === 'betNow' && (
          <Bet offer={offer} play={play} gold={view.gold} step={options.popups.betNow.wagerStepGold} />
        )}
        {offer.kind === 'dragon' && (
          <>
            <div aria-hidden className="extra-dragon">
              <Scrap kind="dragon" />
            </div>
            <p>
              <b>+{options.balance.dragonStrengthBonus} strength</b> for the rest of the game. One dragon per
              game.
            </p>
            <button
              className="extra-action"
              onClick={() => play('buy')}
              disabled={view.gold < options.balance.dragonPriceGold}
            >
              <span>Buy for {options.balance.dragonPriceGold.toLocaleString()} gold</span>
            </button>
          </>
        )}
        {!challenge && (
          <button className="extra-skip" onClick={() => play('decline')}>
            No thanks
          </button>
        )}
      </div>
    </section>
  )
}

function Bet({
  offer,
  play,
  gold,
  step,
}: {
  offer: Extract<Offer, { kind: 'betNow' }>
  play: Play
  gold: number
  step: number
}) {
  const [stake, setStake] = useState(step)
  const max = Math.floor(gold / step) * step
  const amount = Math.min(stake, max)
  return (
    <>
      <p className="extra-claim">{offer.label}</p>
      <label className="extra-range">
        Bet {amount} gold <span>Return {amount * offer.prediction.multiplier} gold</span>
        <input
          aria-label="Gold wager"
          type="range"
          value={amount}
          min={Math.min(step, max)}
          max={max}
          step={step}
          disabled={!max}
          onChange={(e) => setStake(Number(e.target.value))}
        />
      </label>
      <p>
        {offer.prediction.multiplier}× includes your stake. A loss costs {amount} gold.
      </p>
      <button className="extra-action" onClick={() => play('bet', amount)} disabled={!amount}>
        <span>{amount ? 'Wager ' + amount + ' gold' : 'Not enough gold'}</span>
      </button>
    </>
  )
}

const gestureText = {
  tap: ['Tap once', Touch],
  up: ['Swipe up', ArrowUp],
  down: ['Swipe down', ArrowDown],
  left: ['Swipe left', ArrowLeft],
  right: ['Swipe right', ArrowRight],
} as const

function GesturePad({
  target,
  play,
  distance,
  step,
}: {
  target: Gesture
  play: Play
  distance: number
  step: number
}) {
  const [text, Icon] = gestureText[target]
  const down = useRef<{ id: number; x: number; y: number } | undefined>(undefined)
  function release(e: PointerEvent<HTMLButtonElement>) {
    const origin = down.current
    if (!origin || origin.id !== e.pointerId) return
    down.current = undefined
    const x = e.clientX - origin.x,
      y = e.clientY - origin.y
    const gesture =
      Math.max(Math.abs(x), Math.abs(y)) < distance
        ? 'tap'
        : Math.abs(x) > Math.abs(y)
          ? x > 0
            ? 'right'
            : 'left'
          : y > 0
            ? 'down'
            : 'up'
    play('answer', gesture, step)
  }
  return (
    <button
      className="extra-gesture"
      onPointerDown={(e) => {
        if (!e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        down.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerCancel={() => {
        down.current = undefined
      }}
      onPointerUp={release}
      onKeyDown={(e) => {
        if (e.repeat) return
        const keys: Record<string, Gesture> = {
          ArrowUp: 'up',
          ArrowDown: 'down',
          ArrowLeft: 'left',
          ArrowRight: 'right',
          Enter: 'tap',
          ' ': 'tap',
        }
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault()
          play('answer', keys[e.key], step)
        }
      }}
    >
      <Icon size={60} aria-hidden />
      <b>{text}</b>
    </button>
  )
}

function ChallengeBoard({
  game,
  time,
  o,
  play,
}: {
  game: Challenge
  time: number
  o: Options['popups']
  play: Play
}) {
  // Index fast taps locally so two correct inputs within a round trip
  // still arrive with distinct positions. The host verifies each step.
  const queued = useRef(0)
  function choose(index: number) {
    if (game.kind === 'simonSays') {
      queued.current = Math.max(game.step, queued.current)
      play('answer', index, queued.current++)
    } else play('answer', index)
  }
  if (game.kind === 'bopIt')
    return (
      <>
        <p>
          {game.step + 1} / {game.actions.length}
        </p>
        <GesturePad
          key={game.step}
          target={game.actions[game.step]}
          play={play}
          step={game.step}
          distance={o.bopIt.swipeDistancePx}
        />
      </>
    )
  if (game.kind === 'popAllTheBubbles') {
    const { spawnIntervalMs, lifetimeSeconds } = o[game.kind]
    const lifetime = lifetimeSeconds * 1000
    return (
      <>
        <p>
          {game.popped.filter(Boolean).length} / {game.popped.length}
        </p>
        <div className="extra-bubbles">
          {game.popped.map((hit, i) => {
            const cell = game.cells[i % game.cells.length]
            const age = time - game.start - i * spawnIntervalMs
            if (hit || age < 0 || age >= lifetime) return null
            const remaining = seconds(lifetime - age)
            return (
              <button
                key={i}
                aria-label={'Bubble ' + (i + 1)}
                aria-description={remaining + ' left'}
                style={
                  {
                    '--normal': 1 + Math.floor(cell / 3) + ' / ' + (1 + (cell % 3)),
                    '--wide': 1 + Math.floor(cell / 6) + ' / ' + (1 + (cell % 6)),
                    '--size': 1 - (age / lifetime) * 0.22,
                  } as CSSProperties
                }
                onClick={() => play('answer', i)}
              >
                <span aria-hidden="true" data-time={remaining} />
              </button>
            )
          })}
        </div>
      </>
    )
  }
  const { cueMs, gapMs } = o.simonSays
  const elapsed = time - game.start,
    period = cueMs + gapMs
  const watching = game.kind === 'simonSays' && time < game.respondAt
  const index = Math.floor(elapsed / period)
  const cue =
    game.kind === 'simonSays' && watching && elapsed >= 0 && elapsed % period < cueMs
      ? game.order[index]
      : undefined
  return (
    <>
      {game.kind === 'confusingColorTap' ? (
        <>
          <div className={'extra-word extra-c' + game.ink}>{colors[game.word]}</div>
        </>
      ) : elapsed < 0 ? (
        <p>Starts in {seconds(-elapsed)}</p>
      ) : (
        <p>
          {watching ? 'Watch ' + (index + 1) : 'Your turn · ' + game.step} / {game.order.length}
        </p>
      )}
      <div className="extra-swatches" data-watch={watching}>
        {colors.map((name, i) => (
          <button
            key={name}
            className={'extra-c' + i + (cue === i ? ' lit' : '')}
            disabled={watching}
            onClick={() => choose(i)}
          >
            <span>{name}</span>
          </button>
        ))}
      </div>
    </>
  )
}
