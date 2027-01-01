import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Mic, Moon, Pointer as Touch, X, Zap } from 'lucide-react'
import type { BonusProps } from '../bonus'
import type { Options } from '../types'
import type { BonusView, ActiveTask } from './host'
import { colors, type Challenge, type Gesture } from './challenges'
import { startCry, startRock, rocking } from './sensors'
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

// The panel stays mounted for this session while a showdown hides the feed.
// Keep at most one attempt per relic. Never retain a pointer or a live sensor.
type Attempt = { id: number; heldMs: number; swing: ReturnType<typeof rocking> }
type Attempts = Map<ActiveTask['kind'], Attempt>

export function BonusPanel(props: BonusProps) {
  const [attempts] = useState<Attempts>(() => new Map())
  if (!props.value) return null
  return <Feed {...props} view={props.value as BonusView} attempts={attempts} />
}
function Feed(props: BonusProps & { view: BonusView; attempts: Attempts }) {
  const { view, paused } = props
  const { tasks, offer, notice, boostUntil } = view
  const [, redraw] = useState(0)
  const active = offer && 'challenge' in offer && !!offer.challenge
  useEffect(() => {
    if (paused) return
    const timer = setInterval(() => redraw((n) => n + 1), active ? 32 : 150)
    return () => clearInterval(timer)
  }, [paused, active])
  const time = props.now()
  return (
    <aside className="extra-feed" data-challenge={active || undefined}>
      {(notice || boostUntil) && (
        <div className="extra-notice" role="status">
          {notice?.text}
          {boostUntil && (
            <span>
              <Zap size={14} /> Boost {seconds(boostUntil - time)}
            </span>
          )}
        </div>
      )}
      {!!tasks.length && (
        <div className="extra-tasks">
          {tasks.map((task) => (
            <SensorTask key={task.id} {...props} task={task} />
          ))}
        </div>
      )}
      {offer && <Popup key={offer.id} offer={offer} time={time} {...props} />}
    </aside>
  )
}

function SensorTask({
  task,
  paused,
  now,
  send,
  options,
  attempts,
}: BonusProps & { task: ActiveTask; attempts: Attempts }) {
  const baby = task.kind === 'rockTheBaby'
  const { rockTheBaby: rock, battleCry: cry } = options.relics
  const holdMs = cry.ambientSampleMs + cry.holdMs
  const stop = useRef<(() => void) | undefined>(undefined)
  const touch = useRef<number | undefined>(undefined)
  const completed = useRef(false)
  const [attempt] = useState(() => {
    const saved = attempts.get(task.kind)
    return saved?.id === task.id ? saved : { id: task.id, heldMs: 0, swing: rocking(rock) }
  })
  // The host shifts task.start by the time spent in the showdown.
  const elapsed = () => now() - task.start
  const [meter, setMeter] = useState({ status: '', progress: attempt.heldMs / holdMs })
  const fallback = baby ? 'Drag left & right' : 'Hold to cheer'
  function release() {
    stop.current?.()
    stop.current = undefined
    touch.current = undefined
  }
  useEffect(() => {
    attempts.set(task.kind, attempt)
    if (paused && !completed.current) setMeter({ status: '', progress: attempt.heldMs / holdMs })
    if (!paused && completed.current) send({ op: 'complete', id: task.id })
    return release
  }, [paused])
  function report(next: typeof meter & { complete?: boolean }) {
    if (completed.current || paused) return
    if (next.complete) {
      completed.current = true
      release()
      setMeter({ status: 'Done!', progress: 1 })
      send({ op: 'complete', id: task.id })
    } else {
      setMeter((prev) => (prev.status === next.status && prev.progress === next.progress ? prev : next))
    }
  }
  function sensor() {
    release()
    // A microphone attempt needs a fresh room sample and continuous sound.
    attempt.heldMs = 0
    setMeter({ status: 'Connecting…', progress: 0 })
    stop.current = baby ? startRock(rock, elapsed, report, attempt.swing) : startCry(cry, now, report)
  }
  // A touch never opens a permission prompt. It also cancels a stale or
  // unusable sensor, so switching input doesn't need a page reload.
  function startTouch(id: number) {
    if (paused || completed.current || touch.current !== undefined) return
    release()
    touch.current = id
    if (baby) return
    const start = elapsed() - attempt.heldMs
    let frame = 0
    function holding() {
      attempt.heldMs = Math.max(attempt.heldMs, elapsed() - start)
      const progress = Math.min(1, attempt.heldMs / holdMs)
      report({ progress, complete: progress >= 1, status: 'Keep holding…' })
      if (touch.current === id) frame = requestAnimationFrame(holding)
    }
    stop.current = () => cancelAnimationFrame(frame)
    holding()
  }
  function rockTouch(side: number) {
    report(attempt.swing(side * rock.minimumTiltDegrees, elapsed(), 'touch'))
  }
  function slide(e: PointerEvent<HTMLButtonElement>) {
    if (!baby || e.pointerId !== touch.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const position = (e.clientX - rect.left) / rect.width
    rockTouch(position < 0.35 ? -1 : position > 0.65 ? 1 : 0)
  }
  function endTouch(id: number) {
    if (touch.current !== id) return
    release()
    if (!baby && !completed.current) {
      attempt.heldMs = 0
      setMeter({ status: '', progress: 0 })
    }
  }
  return (
    <div className="extra-task">
      <button
        className="extra-touch"
        disabled={paused || completed.current}
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          startTouch(e.pointerId)
          slide(e)
        }}
        onPointerMove={slide}
        onPointerUp={(e) => endTouch(e.pointerId)}
        onPointerCancel={(e) => endTouch(e.pointerId)}
        onLostPointerCapture={(e) => endTouch(e.pointerId)}
        onKeyDown={(e) => {
          if (e.repeat) return
          if (baby && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault()
            startTouch(-1)
            if (touch.current === -1) rockTouch(e.key === 'ArrowLeft' ? -1 : 1)
          }
          if (!baby && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault()
            startTouch(-1)
          }
        }}
        onKeyUp={() => endTouch(-1)}
        onBlur={() => endTouch(-1)}
      >
        <span>
          <b>
            {baby ? 'Rock the Baby' : 'Battle Cry'} · {seconds(task.until - now())}
          </b>
          <span>
            {meter.status.endsWith('unavailable')
              ? baby
                ? 'No tilt · Drag ↔'
                : 'No mic · Hold'
              : meter.status || fallback}
          </span>
        </span>
      </button>
      <button
        className="extra-sensor"
        aria-label={baby ? 'Enable tilt' : 'Enable microphone'}
        disabled={paused || completed.current}
        onClick={sensor}
      >
        {baby ? <Moon /> : <Mic />}
        {baby ? 'Tilt' : 'Mic'}
      </button>
      <i style={{ transform: 'scaleX(' + meter.progress + ')' }} />
    </div>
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
          <strong className={until - time <= 5000 ? 'urgent' : ''}>{seconds(until - time)}</strong>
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
    game.kind === 'simonSays' && watching && elapsed % period < cueMs ? game.order[index] : undefined
  return (
    <>
      {game.kind === 'confusingColorTap' ? (
        <>
          <div className={'extra-word extra-c' + game.ink}>{colors[game.word]}</div>
        </>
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
