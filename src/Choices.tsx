import { useState } from 'react'
import { Check } from 'lucide-react'
import { Countdown, Mascot, Modal, Scrap, Sticker } from './common'
import { moodOf } from './genie/selection'
import { CutType } from './Lettering'
import { StatIcon } from './StatIcon'
import type { Snapshot } from './messages'
import type { Prompt } from './prompts'
import { showdownThreshold } from './progressionRules'
import './choices.css'

function choiceLabels(view: Snapshot, picks: number) {
  if (view.phase === 'partner') return ['Choose a partner', 'Confirm partner']
  if (view.phase === 'wish')
    return picks === 2 ? ['Pick two wishes', 'Take both wishes'] : ['Make a wish', 'Take this wish']
  return view.genie === view.player.id ? ['Pick a perk', 'Take this perk'] : ['Vote for a perk', 'Cast vote']
}

function SlipMark({ index, rarity, phase }: { index: number; rarity?: string; phase: Snapshot['phase'] }) {
  if (phase === 'partner') return <Scrap kind="hand" />
  if (rarity === 'head') return <Scrap kind="orange" />
  const stamps =
    phase === 'wish'
      ? (['genie', 'hand', 'eye', 'coin', 'dragon'] as const)
      : (['human', 'planet', 'eye', 'coin', 'saturn'] as const)
  return <Scrap kind={rarity === 'legendary' ? 'lamp' : stamps[index % stamps.length]} />
}

// Rotation and popup notices resize the list without firing another focus event.
function keepFocusedPickVisible(cards: HTMLDivElement | null) {
  if (!cards) return
  const observer = new ResizeObserver(() => {
    cards.querySelector(':focus-visible')?.scrollIntoView({ block: 'nearest' })
  })
  observer.observe(cards)
  return () => observer.disconnect()
}

export function Choices({
  view,
  prompt,
  now,
  send,
}: {
  view: Snapshot
  prompt: Prompt
  now: () => number
  send: (slots: number[], confirm: boolean) => void
}) {
  // The parent remounts us for a new prompt or pause. Until the first tap,
  // follow the draft sent by the host. Keep taps responsive between snapshots.
  const [local, setLocal] = useState<number[]>()
  const slots = local ?? prompt.draft
  function select(i: number) {
    const next = slots.includes(i) ? slots.filter((n) => n !== i) : [...slots, i].slice(-prompt.picks)
    setLocal(next)
    send(next, false)
  }
  const wish = view.phase === 'wish'
  const partner = view.phase === 'partner'
  const humanVote = view.phase === 'vote' && view.genie !== view.player.id
  const head = prompt.items[0]?.rarity === 'head'
  // Position-dependent wishes need the original slot even when both picks are marked.
  const numbered = wish && !head
  if (prompt.locked) {
    const showGenie = view.genie === view.player.id || view.genieMask === 'drama'
    return (
      <div className="idle locked">
        <Check aria-hidden />
        <Mascot
          mask={view.genieMask}
          mood={moodOf(view)}
          kind={wish ? 'wish' : humanVote ? 'human' : showGenie ? 'palace' : 'tiger'}
        />
        <h2>
          <CutType stock="sky">Locked in!</CutType>
        </h2>
        <Countdown now={now} until={view.until} />
      </div>
    )
  }
  const [title, action] = choiceLabels(view, prompt.picks)
  return (
    <section className="choices" aria-labelledby="choice-title" inert={view.paused}>
      <header>
        {wish || partner ? (
          <Mascot
            mask={view.genieMask}
            mood={moodOf(view)}
            kind={wish ? 'wish' : view.genie === view.player.id ? 'palace' : 'tiger'}
          />
        ) : (
          <Sticker mask={view.genieMask} game={view.game} />
        )}
        <div>
          {prompt.title && <span>{prompt.title}</span>}
          <h2 id="choice-title">
            <CutType stock="sky">{title}</CutType>
          </h2>
        </div>
        <Countdown now={now} until={view.until} />
      </header>
      {partner && <p>Partners stay together all game.</p>}
      {head && <p>An orange head holds your IQ at zero until you become Genie. Pick two wishes next time.</p>}
      <div className="cards" ref={keepFocusedPickVisible}>
        {prompt.items.map((item, i) => (
          <button
            key={i}
            className={'pick ' + (item.wingdings ? 'symbols ' : '') + (item.rarity ?? '')}
            aria-pressed={slots.includes(i)}
            onClick={() => select(i)}
          >
            <span className="ticket">
              <span className="slot" aria-hidden="true">
                {slots.includes(i) ? (
                  <Check />
                ) : (
                  <SlipMark phase={view.phase} rarity={item.rarity} index={i} />
                )}
                {numbered && <i>{i + 1}</i>}
              </span>
              <span className="description">
                {numbered && <span className="read-title">Wish {i + 1}. </span>}
                {item.rarity && item.rarity !== 'head' && item.rarity !== 'common' && (
                  <small>{item.rarity}</small>
                )}
                <b>{item.name}</b>
                {item.text && !head && <span>{item.text}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
      <button className="action" disabled={slots.length !== prompt.picks} onClick={() => send(slots, true)}>
        <CutType>{action}</CutType>
      </button>
    </section>
  )
}

export function WishBook({ view, close }: { view: Snapshot; close: () => void }) {
  const copies = new Map<string, number>()
  for (const id of view.player.wishIds) copies.set(id, (copies.get(id) ?? 0) + 1)
  return (
    <Modal title="Your wishes" close={close}>
      <dl className="balances">
        <div>
          <dt>
            <StatIcon stat="gold" />
          </dt>
          <dd>{view.player.stats.gold}</dd>
        </div>
        <div>
          <dt>
            <StatIcon stat="strength" />
          </dt>
          <dd>{view.player.stats.strength}</dd>
        </div>
        <div>
          <dt>Humanity</dt>
          <dd>{view.humanity}</dd>
        </div>
        <div>
          <dt>Genieousness</dt>
          <dd>
            {view.genieousness}/{showdownThreshold}
          </dd>
        </div>
      </dl>
      {!view.wishes.length && <p>Win a round to pick a wish.</p>}
      <div className="wish-list">
        {view.wishes.map((w) => (
          <div className={view.player.hasOrangeHead ? 'entry cipher' : 'entry'} key={w.id}>
            <b>
              {copies.get(w.id)}× {w.name}
            </b>
            <br />
            {w.text}
            {w.rarity === 'legendary' && <small> · Legendary · One per match</small>}
          </div>
        ))}
      </div>
    </Modal>
  )
}
