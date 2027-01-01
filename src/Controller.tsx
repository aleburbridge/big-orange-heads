import { HashBrown } from './HashBrown'
import { maskStyle, moodOf } from './genie/selection'
import { useEffect, useState } from 'react'
import { ArrowRight, Backpack, Check, Gem, RotateCcw, Smartphone } from 'lucide-react'
import { savedName } from './net'
import { games } from './catalog'
import { BonusPanel } from './extras'
import { usePhone, type ControllerProps } from './usePhone'
import { MaskPicker } from './MaskPicker'
import { GenieName } from './GenieName'
import { DepthScene, useDepthTilt } from './DepthScene'
import { Orrery } from './sky/Orrery'
import { StatIcon } from './StatIcon'
import { RoundPanel } from './RoundPanel'
import { showdownTitle, showdownReady } from './showdown'
import { isLive, isReady, isShowdown, type Snapshot } from './messages'
import { Sticker, Mascot, Countdown, Modal, sideName, Scrap } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'
import './choices.css'

export function Controller(props: ControllerProps) {
  const { room } = props
  const { root, lobby, match, name, setName, join, status, error, send } = usePhone(props)
  const view = match?.view
  const setup = match?.setup
  const resumeName = room && !lobby && !view && !status ? savedName(room, true) : undefined
  const [bag, setBag] = useState(false)
  const [waves, setWaves] = useState(0)
  useEffect(() => {
    setBag(false)
    root.current?.ownerDocument.defaultView?.scrollTo(0, 0)
  }, [view?.session, view?.player.id, view?.phase])
  const isGenie = view && view.genie === view.player.id
  const controlled = view && (isLive(view.phase) || isReady(view.phase))
  const phone = useDepthTilt<HTMLElement>(
    !bag && !view?.paused && (!view || isReady(view.phase) || view.phase === 'spin'),
  )
  return (
    <main
      ref={phone}
      className="phone"
      style={maskStyle(view?.genieMask, moodOf(view))}
      data-genie={isGenie || undefined}
      data-game={view?.game}
      data-phase={view?.phase ?? (lobby ? 'lobby' : 'join')}
    >
      <Orrery />
      {room && !view && !lobby && (
        <div className="phone-join">
          <div className="cover">
            <DepthScene>
              <Mascot kind="palace" />
            </DepthScene>
            <Masthead />
          </div>
          {status ? (
            <div className="paper stamp" role="status">
              {status}…
            </div>
          ) : (
            <form
              className="paper stamp"
              onSubmit={(e) => {
                e.preventDefault()
                join(name)
              }}
            >
              {resumeName && (
                <button type="button" className="action secondary" onClick={() => join(resumeName, true)}>
                  <span>Rejoin as {resumeName}</span>
                </button>
              )}
              <div className="name-line">
                <label htmlFor="name">Your name</label>
                <span className="eyebrow">Room {room.slice(0, 8)}</span>
              </div>
              <input
                id="name"
                autoComplete="nickname"
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button className="action" disabled={!name.trim()}>
                <CutType>Join game</CutType> <ArrowRight />
              </button>
            </form>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {lobby && !view && (
        <div className="phone-join">
          <h1>
            <span>{name},</span> <CutType stock="sky">you’re in!</CutType>
          </h1>
          <button
            className="buzz"
            aria-label="Tap to wave"
            onClick={() => {
              send({ type: 'buzz' })
              setWaves((n) => n + 1)
            }}
          >
            <Mascot key={waves} kind="palace" mask={lobby.mask} />
            <span className="wave-label">
              <CutType>Tap to wave</CutType>
            </span>
          </button>
          <MaskPicker
            label="Choose your Genie mask"
            selected={lobby.mask}
            choose={(mask) => send({ type: 'mask', mask })}
          />
          <span className="admission">
            Seat {lobby.index + 1} · {lobby.count}/8
          </span>
        </div>
      )}
      {view && (
        <>
          <header className="phone-bar">
            <Scrap kind={isGenie ? 'genie' : 'human'} />
            <strong>{view.player.name}</strong>
            <span className="role">
              {isGenie ? (
                <>
                  <Gem size={17} /> Genie
                </>
              ) : view.player.hasOrangeHead ? (
                'Orange head'
              ) : (
                <>
                  <HashBrown /> Human
                </>
              )}
              {!isLive(view.phase) && (
                <>
                  {' '}
                  · <StatIcon stat="iq" /> {view.player.stats.iq}
                  {view.iqChange !== undefined && view.iqChange !== 0 && (
                    <b className="iq-shift">
                      {' '}
                      ({view.iqChange > 0 ? '+' : ''}
                      {view.iqChange})
                    </b>
                  )}
                </>
              )}
            </span>
            <button className="icon" onClick={() => setBag(true)} aria-label="My wishes">
              <Backpack />
            </button>
          </header>
          <div className="phone-bonus">
            <BonusPanel
              key={view.session}
              value={view.bonus}
              options={match.options}
              now={match.now}
              paused={view.paused || !!view.cue}
              send={(data) => send({ type: 'bonus', session: view.session, data })}
            />
          </div>
          {controlled && <RoundTitle view={view} />}
        </>
      )}
      <div className="phone-root" hidden={!controlled} inert={!!view?.cue} ref={root} />
      {view && (
        <>
          {isReady(view.phase) && (
            <button
              className="action ready-cta"
              disabled={setup !== 'ready' || view.ready || view.paused}
              onClick={() => send({ type: 'ready', roundId: view.roundId })}
            >
              {view.ready ? (
                <>
                  <Check /> Ready
                </>
              ) : setup === 'ready' ? (
                <CutType>I’m ready</CutType>
              ) : setup === 'failed' ? (
                'Setup failed'
              ) : (
                'Setting up…'
              )}
            </button>
          )}
          {view.cue ? (
            <RoundPanel cue={view.cue} phone />
          ) : view.prompt ? (
            <Choose
              key={view.prompt.id + (view.paused ? '/paused' : '/live')}
              view={view}
              now={match.now}
              send={(slots, confirm) => send({ type: 'choice', id: view.prompt?.id, slots, confirm })}
            />
          ) : (
            !controlled && <Idle view={view} />
          )}
          {bag && (
            <Modal title="Your wishes" close={() => setBag(false)}>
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
                  <dd>{view.genieousness}/100</dd>
                </div>
              </dl>
              {!view.wishes.length && <p>Win a round to pick a wish.</p>}
              <div className="wish-list">
                {view.wishes.map((w) => (
                  <div className={view.player.hasOrangeHead ? 'entry cipher' : 'entry'} key={w.id}>
                    <b>
                      {view.player.wishIds.filter((id) => id === w.id).length}× {w.name}
                    </b>
                    <br />
                    {w.text}
                    {w.rarity === 'legendary' && <small> · Legendary · One per match</small>}
                  </div>
                ))}
              </div>
            </Modal>
          )}
          {view.paused && (
            <div className="paused">
              <div className="paper stamp" role="status">
                <Scrap kind="saturn" />
                <h2>
                  <CutType>Game paused</CutType>
                </h2>
                Keep this tab open.
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}

function RoundTitle({ view }: { view: Snapshot }) {
  const showdown = isShowdown(view.phase)
  const game = games[view.game]
  const title = showdown ? showdownTitle : game.title
  if (isLive(view.phase)) return <h2 className="read-title">{title}</h2>
  const isGenie = view.genie === view.player.id
  const { landscape, instructions } = showdown
    ? showdownReady(isGenie, view.humanity)
    : {
        landscape: game.phoneReady?.landscape,
        instructions: game.phoneReady?.[isGenie ? 'genie' : 'humans'] ?? game.instructions,
      }
  return (
    <div className="phone-title">
      <DepthScene>
        {showdown ? (
          <Mascot mask={view.genieMask} mood={moodOf(view)} kind={isGenie ? 'palace' : 'tiger'} />
        ) : (
          <Sticker game={view.game} />
        )}
      </DepthScene>
      <h2>
        <CutType stock="sky">{title}</CutType>
      </h2>
      {instructions && <p>{instructions}</p>}
      {landscape && !view.ready && (
        <div className="rotate-phone">
          <span aria-hidden>
            <RotateCcw />
            <Smartphone />
          </span>
          Hold your phone sideways
        </div>
      )}
      {view.modifier && (
        <div className="perk">
          {sideName(view.modifier.side)} · {view.modifier.label}
        </div>
      )}
    </div>
  )
}

function Idle({ view: v }: { view: Snapshot }) {
  const title = {
    spin: 'Watch the wheel',
    wish: v.winner === 'humans' ? 'Humans are wishing' : 'The Genie is wishing',
    partner: 'Choosing partners',
    reveal: 'Wishes granted',
    vote: 'Choosing a perk',
    handoff: '',
    victory: v.genieName + ' wins!',
    showdownReady: '',
    showdown: '',
    playing: '',
    ready: '',
  }[v.phase]
  const showGenie =
    v.genie === v.player.id || v.genieMask === 'drama' || v.phase === 'victory' || v.phase === 'handoff'
  const kind = v.phase === 'wish' ? 'wish' : showGenie ? 'palace' : v.phase === 'vote' ? 'human' : 'oracle'
  return (
    <div className="idle" role="status">
      <DepthScene>
        <Mascot mask={v.genieMask} mood={moodOf(v)} kind={kind} />
      </DepthScene>
      <h2>
        {v.phase === 'handoff' ? (
          <>
            <GenieName>{v.genieName}</GenieName> is the Genie
          </>
        ) : v.phase === 'victory' ? (
          title
        ) : (
          <CutType stock="sky">{title}</CutType>
        )}
      </h2>
    </div>
  )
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

function Choose({
  view: v,
  now,
  send,
}: {
  view: Snapshot
  now: () => number
  send: (slots: number[], confirm: boolean) => void
}) {
  const p = v.prompt!
  const [local, setLocal] = useState<{ id: string; slots: number[] }>()
  const slots = local?.id === p.id ? local.slots : p.draft
  function select(i: number) {
    const next = slots.includes(i) ? slots.filter((n) => n !== i) : [...slots, i].slice(-p.picks)
    setLocal({ id: p.id, slots: next })
    send(next, false)
  }
  const wish = v.phase === 'wish'
  const partner = v.phase === 'partner'
  const humanVote = v.phase === 'vote' && v.genie !== v.player.id
  const head = p.items[0]?.rarity === 'head'
  // Position-dependent wishes need the original slot even when both picks are marked.
  const numbered = wish && !head
  if (p.locked) {
    const showGenie = v.genie === v.player.id || v.genieMask === 'drama'
    return (
      <div className="idle locked">
        <Check aria-hidden />
        <Mascot
          mask={v.genieMask}
          mood={moodOf(v)}
          kind={wish ? 'wish' : humanVote ? 'human' : showGenie ? 'palace' : 'tiger'}
        />
        <h2>
          <CutType stock="sky">Locked in!</CutType>
        </h2>
        <Countdown now={now} until={v.until} />
      </div>
    )
  }
  const title = wish
    ? p.picks === 2
      ? 'Pick two wishes'
      : 'Make a wish'
    : partner
      ? 'Choose a partner'
      : humanVote
        ? 'Vote for a perk'
        : 'Pick a perk'
  return (
    <section className="choices" aria-labelledby="choice-title">
      <header>
        {wish || partner ? (
          <Mascot
            mask={v.genieMask}
            mood={moodOf(v)}
            kind={wish ? 'wish' : v.genie === v.player.id ? 'palace' : 'tiger'}
          />
        ) : (
          <Sticker game={v.game} />
        )}
        <div>
          {p.title && <span>{p.title}</span>}
          <h2 id="choice-title">
            <CutType stock="sky">{title}</CutType>
          </h2>
        </div>
        <Countdown now={now} until={v.until} />
      </header>
      {partner && <p>Partners stay together all game.</p>}
      {head && <p>An orange head holds your IQ at zero until you become Genie. Pick two wishes next time.</p>}
      <div className="cards" ref={keepFocusedPickVisible}>
        {p.items.map((item, i) => (
          <button
            key={i}
            className={'pick ' + (item.wingdings ? 'symbols ' : '') + (item.rarity ?? '')}
            aria-pressed={slots.includes(i)}
            onClick={() => select(i)}
          >
            <span className="ticket">
              <span className="slot" aria-hidden="true">
                {slots.includes(i) ? <Check /> : <SlipMark phase={v.phase} rarity={item.rarity} index={i} />}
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
      <button className="action" disabled={slots.length !== p.picks} onClick={() => send(slots, true)}>
        <CutType>
          {wish
            ? p.picks === 2
              ? 'Take both wishes'
              : 'Take this wish'
            : partner
              ? 'Confirm partner'
              : humanVote
                ? 'Cast vote'
                : 'Take this perk'}
        </CutType>
      </button>
    </section>
  )
}
