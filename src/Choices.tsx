import { useState } from 'react'
import { Check } from 'lucide-react'
import { Countdown, Mascot, Modal, Scrap, Sticker } from './common'
import { moodOf } from './genie/selection'
import { WishPaper } from './WishPaper'
import { CutType } from './Lettering'
import type { Snapshot } from './messages'
import type { Choice, Prompt } from './prompts'
import './choices.css'

function choiceLabels(view: Snapshot, picks: number) {
  if (view.phase === 'game') return ['Choose a game', 'Choose game']
  if (view.phase === 'twist') return ['Pick a twist', 'Begin reign']
  return picks === 2 ? ['Pick two wishes', 'Take both wishes'] : ['Make a wish', 'Take this wish']
}

function SlipMark({ index, item, view }: { index: number; item: Choice; view: Snapshot }) {
  if (item.rarity === 'head') return <Scrap kind="orange" />
  if (view.phase === 'wish' && view.game === 'horseRace') {
    if (item.name === 'Banana Peel') return <Scrap kind="peel" />
    if (item.name === 'Top Speed') return <Scrap kind="point" />
  }
  const stamps =
    view.phase === 'wish'
      ? (['genie', 'hand', 'eye', 'coin', 'dragon'] as const)
      : (['chess', 'eye', 'planet', 'horse', 'saturn'] as const)
  return <Scrap kind={stamps[index % stamps.length]} />
}

// Rotation and viewport changes resize the list without firing another focus event.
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
  const head = prompt.items[0]?.rarity === 'head'
  const numbered = wish && !head
  if (prompt.locked) {
    const showGenie = view.genie === view.player.id || view.genieMask === 'drama'
    return (
      <div className="idle locked">
        <Check aria-hidden />
        <Mascot
          mask={view.genieMask}
          mood={moodOf(view)}
          kind={wish ? 'wish' : showGenie ? 'palace' : 'tiger'}
        />
        <h2>
          <CutType stock="sky">Locked in!</CutType>
        </h2>
        <Countdown now={now} until={view.until} paused={view.paused} />
      </div>
    )
  }
  // A two-wish lock plays one chime, regardless of selection order.
  const chime = wish
    ? ['legendary', 'rare', 'common', 'head'].find((tier) =>
        slots.some((i) => prompt.items[i].rarity === tier),
      )
    : undefined
  const [title, action] =
    prompt.title === 'My Nakama' ? ['Choose a teammate', 'Link reloads'] : choiceLabels(view, prompt.picks)
  return (
    <section className="choices" aria-labelledby="choice-title" inert={view.paused}>
      <header>
        {wish || view.phase === 'game' ? (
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
        <Countdown now={now} until={view.until} paused={view.paused} />
      </header>
      {head && <p>An orange head holds your IQ at zero until this reign ends. Pick two wishes next time.</p>}
      <div className="cards" ref={keepFocusedPickVisible}>
        {prompt.items.map((item, i) => (
          <button
            key={i}
            className={'pick ' + (item.wingdings ? 'symbols ' : '') + (item.rarity ?? '')}
            data-selection-sound={wish && item.rarity ? 'wish-click' : undefined}
            aria-pressed={slots.includes(i)}
            onClick={() => select(i)}
          >
            <WishPaper className="ticket" rarity={item.rarity}>
              <span className="slot" aria-hidden="true">
                {slots.includes(i) ? <Check /> : <SlipMark view={view} item={item} index={i} />}
                {numbered && <i>{i + 1}</i>}
              </span>
              <span className="description">
                {numbered && <span className="read-title">Wish {i + 1}. </span>}
                {item.rarity && !head && <small>{item.rarity}</small>}
                <b>{item.name}</b>
                {item.text && !head && <span>{item.text}</span>}
              </span>
            </WishPaper>
          </button>
        ))}
      </div>
      <button
        className="action"
        data-selection-sound={chime}
        disabled={slots.length !== prompt.picks}
        onClick={() => send(slots, true)}
      >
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
      <p>Wishes last for this reign. Copies of the same wish stack.</p>
      {!view.wishes.length && <p>Play a round to pick your first wish.</p>}
      <div className="wish-list">
        {view.wishes.map((w) => (
          <WishPaper
            rarity={w.rarity}
            className={view.player.hasOrangeHead ? 'entry cipher' : 'entry'}
            key={w.id}
          >
            <small>{w.rarity}</small>
            <b>
              {copies.get(w.id)}× {w.name}
            </b>
            <br />
            {w.text}
          </WishPaper>
        ))}
      </div>
    </Modal>
  )
}
