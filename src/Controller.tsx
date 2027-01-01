import { requestSensors } from './motion/access'
import { HashBrown } from './HashBrown'
import { maskStyle, moodOf } from './genie/selection'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, Check, Gem, RotateCcw, Smartphone } from 'lucide-react'
import { createPhone, savedName, type PhoneLink } from './net'
import { games } from './catalog'
import { BonusPanel } from './extras'
import type { Game, Options } from './types'
import { MaskPicker } from './MaskPicker'
import { GenieName } from './GenieName'
import { DepthScene, useDepthTilt } from './DepthScene'
import { Orrery } from './sky/Orrery'
import { StatIcon } from './StatIcon'
import { RoundPanel } from './RoundPanel'
import { showdownController, showdownTitle, instructions } from './showdown'
import { isLive, isReady, isShowdown, type HostPacket, type Snapshot } from './messages'
import { Sticker, Mascot, Countdown, Modal, sideName, Scrap } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'
import './choices.css'

type Lobby = Extract<HostPacket, { type: 'lobby' }>
type Active = { id: string; handle: ReturnType<Game['controller']>; paused: boolean }
type ControllerProps =
  | { room: string; connect?: never }
  | { room?: never; connect: (receive: (packet: HostPacket) => void) => PhoneLink }

export function Controller({ room, connect }: ControllerProps) {
  const [name, setName] = useState(() => (room && savedName(room)) || '')
  const [motionStatus, setMotionStatus] = useState('Enable motion')
  function enableSensors() {
    setMotionStatus('Checking motion…')
    void requestSensors().then(setMotionStatus)
  }
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lobby, setLobby] = useState<Lobby>()
  const [view, setView] = useState<Snapshot>()
  const [setup, setSetup] = useState(false)
  const [bag, setBag] = useState(false)
  const [test, setTest] = useState(0)
  const link = useRef<PhoneLink | undefined>(undefined)
  const options = useRef<Options | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const active = useRef<Active | undefined>(undefined)
  const snapshot = useRef<Snapshot | undefined>(undefined)
  const session = useRef<string | undefined>(undefined)
  const synchronized = useRef(0)
  const now = useCallback(() => {
    const state = snapshot.current
    return state ? state.now + (state.paused || state.cue ? 0 : performance.now() - synchronized.current) : 0
  }, [])
  function stop() {
    active.current?.handle.stop?.()
    active.current = undefined
    root.current?.replaceChildren()
    setSetup(false)
  }
  function clear() {
    stop()
    snapshot.current = undefined
    setLobby(undefined)
    setView(undefined)
    setBag(false)
  }
  function handle(packet: HostPacket) {
    if (packet.type === 'lobby') {
      if (snapshot.current) clear()
      setLobby(packet)
    } else if (packet.type === 'init') {
      clear()
      session.current = packet.session
      options.current = packet.options
    } else if (packet.type === 'control') {
      if (active.current?.id === packet.roundId) active.current.handle.receive?.(packet.data)
    } else if (packet.type === 'state' && packet.session === session.current && options.current) {
      const { roundId, phase, paused } = packet
      const old = snapshot.current
      snapshot.current = packet
      synchronized.current = performance.now()
      if (phase !== old?.phase) {
        setBag(false)
        root.current?.ownerDocument.defaultView?.scrollTo(0, 0)
      }
      setView(packet)
      if (!isLive(phase) && !isReady(phase)) {
        if (active.current) stop()
        return
      }
      if (active.current?.id !== roundId) {
        stop()
        const controller = isShowdown(phase) ? showdownController : games[packet.game].controller
        const handle = controller({
          root: root.current!,
          playerId: packet.player.id,
          options: options.current,
          now: () =>
            snapshot.current && isLive(snapshot.current.phase)
              ? Math.max(0, now() - snapshot.current.roundStart)
              : 0,
          send: (data, delivery) => {
            if (
              snapshot.current &&
              isLive(snapshot.current.phase) &&
              !snapshot.current.cue &&
              !snapshot.current.paused &&
              active.current?.id === roundId
            )
              link.current?.send({ type: 'control', roundId, data }, delivery)
          },
        })
        active.current = { id: roundId, handle, paused: false }
        void Promise.resolve(handle.ready)
          .then(() => {
            if (active.current?.handle !== handle) return
            setSetup(true)
            if (snapshot.current && isLive(snapshot.current.phase))
              link.current?.send({ type: 'ready', roundId })
          })
          .catch(() => setError('Controller setup failed. Reload this tab to try again.'))
      }
      const held = paused || !!packet.cue
      if (active.current.paused !== held) {
        active.current.paused = held
        active.current.handle.paused?.(held)
      }
    }
  }
  const resumeName = room && !lobby && !view && !status ? savedName(room, true) : undefined
  function join(label: string, resume = false) {
    if (!room || !label.trim()) return
    link.current?.close()
    setError('')
    link.current = createPhone(
      room,
      label.trim(),
      {
        status: setStatus,
        connected: (_, name) => {
          setName(name)
          setStatus('Connected')
        },
        disconnected: clear,
        error: (text) => {
          setError(text)
          setStatus('')
        },
        receive: (msg) => handle(msg as HostPacket),
      },
      resume,
    )
  }
  useEffect(() => {
    if (connect) link.current = connect(handle)
    else {
      const user = savedName(room)
      if (user) join(user)
    }
    return () => {
      link.current?.close()
      active.current?.handle.stop?.()
      active.current = undefined
    }
  }, [room, connect])
  useEffect(() => {
    if (!lobby) return
    let n = 0
    function sample(event: DeviceOrientationEvent) {
      if (event.gamma !== null) link.current?.send({ type: 'sample', seq: ++n, tilt: event.gamma }, 'fast')
    }
    window.addEventListener('deviceorientation', sample)
    return () => window.removeEventListener('deviceorientation', sample)
  }, [lobby?.index, !!lobby])
  useEffect(() => {
    // A motion round or a quiet vote can outlast the display's idle timer.
    if (!view || view.phase === 'victory' || !navigator.wakeLock) return
    let disposed = false
    let lock: WakeLockSentinel | undefined
    const acquire = async () => {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const handle = await navigator.wakeLock.request('screen')
        if (disposed) void handle.release()
        else lock = handle
      } catch {
        // A device in battery saver can decline. Normal play remains available.
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [view?.session, view?.phase === 'victory'])
  const isGenie = view && view.genie === view.player.id
  const landscape =
    view &&
    (isShowdown(view.phase)
      ? !isGenie
      : view.game === 'thingThing' || view.game === 'penguins' || view.game === 'heartAttack')
  const controlled = view && (isLive(view.phase) || isReady(view.phase))
  const phone = useDepthTilt<HTMLElement>(
    !bag && !view?.paused && (!view || isReady(view.phase) || view.phase === 'spin'),
  )
  const sendBonus = useCallback(
    (data: unknown) => link.current?.send({ type: 'bonus', session: snapshot.current?.session, data }),
    [],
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
                enableSensors()
                join(name)
              }}
            >
              {resumeName && (
                <button
                  type="button"
                  className="action secondary"
                  onClick={() => {
                    enableSensors()
                    join(resumeName, true)
                  }}
                >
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
              link.current?.send({ type: 'buzz' })
              setTest((t) => t + 1)
            }}
          >
            <Mascot key={test} kind="palace" />
            <span className="wave-label">
              <CutType>Tap to wave</CutType>
            </span>
          </button>
          <MaskPicker
            label="Choose your Genie mask"
            selected={lobby.mask}
            taken={lobby.taken}
            choose={(mask) => link.current?.send({ type: 'mask', mask })}
          />
          {lobby.index === 0 && (
            <button
              className="action"
              disabled={!lobby.canStart}
              onClick={() => link.current?.send({ type: 'start' })}
            >
              <CutType>Start game</CutType>
            </button>
          )}
          <button className="motion-access" onClick={enableSensors} aria-live="polite">
            {motionStatus}
          </button>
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
              options={options.current!}
              now={now}
              paused={view.paused || !!view.cue}
              send={sendBonus}
            />
          </div>
          {isLive(view.phase) && (
            <h2 className="read-title">{isShowdown(view.phase) ? showdownTitle : games[view.game].title}</h2>
          )}
          {isReady(view.phase) && (
            <div className="phone-title">
              <DepthScene>
                {isShowdown(view.phase) ? (
                  <Mascot mask={view.genieMask} mood={moodOf(view)} kind={isGenie ? 'palace' : 'tiger'} />
                ) : (
                  <Sticker mask={view.genieMask} game={view.game} />
                )}
              </DepthScene>
              <h2>
                <CutType stock="sky">
                  {isShowdown(view.phase) ? showdownTitle : games[view.game].title}
                </CutType>
              </h2>
              {isShowdown(view.phase) ? (
                <p>
                  {view.ball && <strong>You’re ball {view.ball}. </strong>}
                  {instructions(!!isGenie, view.humanity)}
                </p>
              ) : view.game === 'heartAttack' ? (
                <p>
                  {isGenie
                    ? 'Hold and drag to aim. Release Mega Blast to fire. Slam either side.'
                    : 'Hold Shoot under the eyes and heart. Jump the shockwaves.'}
                </p>
              ) : view.game === 'thingThing' ? (
                <p>{isGenie ? 'Find the keycard and escape.' : 'Touch the Genie to attack.'}</p>
              ) : view.game === 'phoneThrow' ? (
                <p>Keep a firm grip. Lift once after the countdown. Motion required.</p>
              ) : (
                games[view.game].instructions && <p>{games[view.game].instructions}</p>
              )}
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
          )}
        </>
      )}
      <div className="phone-root" hidden={!controlled} inert={!!view?.cue} ref={root} />
      {view && (
        <>
          {isReady(view.phase) && (
            <button
              className="action ready-cta"
              disabled={!setup || view.ready || view.paused}
              onClick={() => link.current?.send({ type: 'ready', roundId: view.roundId })}
            >
              {view.ready ? (
                <>
                  <Check /> Ready
                </>
              ) : setup ? (
                <CutType>I’m ready</CutType>
              ) : (
                'Setting up…'
              )}
            </button>
          )}
          {view.cue ? (
            <RoundPanel cue={view.cue} phone ball={view.ball} />
          ) : view.prompt ? (
            <Choose
              key={view.prompt.id + (view.paused ? '/paused' : '/live')}
              view={view}
              now={now}
              send={(slots, confirm) =>
                link.current?.send({ type: 'choice', id: view.prompt?.id, slots, confirm })
              }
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
          <Sticker mask={v.genieMask} game={v.game} />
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
