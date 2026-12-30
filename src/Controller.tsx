import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, Check, Crown, Signal, WandSparkles } from 'lucide-react'
import { createPhone, savedName, type PhoneLink } from './net'
import { games } from './catalog'
import { BonusPanel } from './extras'
import type { Game, Options } from './types'
import type { HostPacket, Snapshot } from './messages'
import { Sticker, Mascot, Countdown, Modal, sideName } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'

type Lobby = { type: 'lobby'; count: number; index: number }
type Active = { id: string; handle: ReturnType<Game['controller']>; paused: boolean }
type ControllerProps =
  | { room: string; connect?: never }
  | { room?: never; connect: (receive: (packet: HostPacket) => void) => PhoneLink }

export function Controller({ room, connect }: ControllerProps) {
  const [name, setName] = useState(() => (room && savedName(room)) || '')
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
    return state ? state.now + (state.paused ? 0 : performance.now() - synchronized.current) : 0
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
      if (phase !== 'playing' && phase !== 'ready') {
        if (active.current) stop()
        return
      }
      if (active.current?.id !== roundId) {
        stop()
        const handle = games[packet.game].controller({
          root: root.current!,
          playerId: packet.player.id,
          options: options.current,
          now: () =>
            snapshot.current?.phase === 'playing' ? Math.max(0, now() - snapshot.current.roundStart) : 0,
          send: (data, delivery) => {
            if (
              snapshot.current?.phase === 'playing' &&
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
            if (snapshot.current?.phase === 'playing') link.current?.send({ type: 'ready', roundId })
          })
          .catch(() => setError('Controller setup failed. Reload this tab to try again.'))
      }
      if (active.current.paused !== paused) {
        active.current.paused = paused
        active.current.handle.paused?.(paused)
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
  const isGenie = view?.genie === view?.player.id
  const offer = view?.copyOffer
  const [buy, setBuy] = useState<{ offerId: string; wishId: string }>()
  const controlled = view && (view.phase === 'playing' || view.phase === 'ready')
  const sendBonus = useCallback(
    (data: unknown) => link.current?.send({ type: 'bonus', session: snapshot.current?.session, data }),
    [],
  )
  return (
    <main className={'phone ' + (view ? 'in-session' : 'paper poster-bg')}>
      {room && !view && !lobby && (
        <div className="phone-join">
          <div className="cover">
            <Mascot />
            <Masthead />
          </div>
          {status ? (
            <div className="paper stamp">{status}…</div>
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
                  Rejoin as {resumeName}
                </button>
              )}
              <label htmlFor="name">What’s your name?</label>
              <input
                id="name"
                autoComplete="nickname"
                maxLength={24}
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button className="action" disabled={!name.trim()}>
                <CutType>Join game</CutType> <ArrowRight />
              </button>
            </form>
          )}
          <span className="eyebrow">Room {room.slice(0, 8)}</span>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {lobby && !view && (
        <div className="phone-join">
          <div className="eyebrow connected">
            <Signal size={19} /> Connected · Seat {lobby.index + 1}
          </div>
          <h1>
            {name}, <CutType>you’re in!</CutType>
          </h1>
          <p>Keep this tab open. The host starts the game.</p>
          <button
            key={test}
            className="buzz"
            aria-label="Tap to wave"

            onClick={() => {
              link.current?.send({ type: 'buzz' })
              setTest((t) => t + 1)
            }}
          >
            <Mascot kind="tiger" />
            <span className="wave-label">
              <CutType>Tap to wave</CutType>
            </span>
          </button>
          <span>{lobby.count} of 8 players joined</span>
        </div>
      )}
      {view && (
        <>
          <header className="phone-bar">
            <i className="seat-mark" aria-hidden="true" />
            <strong>{view.player.name}</strong>
            <span>
              {isGenie ? (
                <>
                  <Crown size={17} /> Genie
                </>
              ) : view.player.hasOrangeHead ? (
                'Orange head'
              ) : (
                'Human'
              )}{' '}
              · {view.player.stats.iq} IQ
              {view.iqChange !== undefined && view.iqChange !== 0 && (
                <b className="iq-shift">
                  {' '}
                  ({view.iqChange > 0 ? '+' : ''}
                  {view.iqChange})
                </b>
              )}
            </span>
            <button
              className="icon"
              onClick={() => {
                setBuy(undefined)
                setBag(true)
              }}
              aria-label="My wishes and relics"
            >
              <Backpack />
            </button>
          </header>
          <div className="phone-bonus">
            <BonusPanel
              key={view.session}
              value={view.bonus}
              options={options.current!}
              now={now}
              paused={view.paused}
              send={sendBonus}
            />
          </div>
          {controlled && (
            <div className={'phone-title ' + view.game}>
              {view.phase === 'ready' && <Sticker game={view.game} />}
              <span className="eyebrow">Round {view.number}</span>
              <h2>
                <CutType stock="sky">{games[view.game].title}</CutType>
              </h2>
              {view.phase === 'ready' && (
                <>
                  <p>{games[view.game].instructions}</p>
                  {view.modifier && (
                    <div className="perk">
                      {sideName(view.modifier.side)} · {view.modifier.label}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
      <div className="phone-root" hidden={!controlled} ref={root} />
      {view && (
        <>
          {view.phase === 'ready' && (
            <button
              className="action ready-cta"
              disabled={!setup || view.ready || view.paused}
              onClick={() => link.current?.send({ type: 'ready', roundId: view.roundId })}
            >
              {view.ready ? (
                <>
                  <Check /> Waiting for others
                </>
              ) : setup ? (
                <CutType>I’m ready</CutType>
              ) : (
                'Setting up…'
              )}
            </button>
          )}
          {offer && !view.ready && !bag && view.player.stats.gold >= offer.price && (
            <button
              className="shop-link"
              onClick={() => {
                setBuy(undefined)
                setBag(true)
              }}
            >
              Copy a wish · {offer.price} gold
            </button>
          )}
          {view.prompt ? (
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
            <Modal title="Your collection" close={() => setBag(false)}>
              <p aria-live="polite">
                {view.player.stats.gold} gold · {view.player.stats.strength} strength ·{' '}
                {view.player.stats.genieousness} Genieousness
              </p>
              <h3>Wishes</h3>
              {offer && (
                <p className="shop-note">
                  Before Ready, add a copy for {offer.price} gold. {offer.remaining} left this round. Your
                  progress carries over.
                </p>
              )}
              {!view.wishes.length && <p>Win a round to pick a wish.</p>}
              {view.wishes.map((w) => (
                <div className={view.player.hasOrangeHead ? 'cipher' : ''} key={w.id}>
                  <b>
                    {view.player.wishIds.filter((id) => id === w.id).length}× {w.name}
                  </b>
                  <br />
                  {w.text}
                  {w.rarity === 'legendary' && <small> · Legendary · One per match</small>}
                  {offer && w.rarity !== 'legendary' && (
                    <button
                      className="action copy-wish"
                      disabled={view.paused || view.player.stats.gold < offer.price}
                      onClick={() => {
                        if (buy?.offerId !== offer.id || buy.wishId !== w.id) {
                          setBuy({ offerId: offer.id, wishId: w.id })
                          return
                        }
                        link.current?.send({ type: 'copy', id: offer.id, wishId: w.id })
                        setBuy(undefined)
                      }}
                    >
                      {view.player.stats.gold < offer.price
                        ? 'Need ' + (offer.price - view.player.stats.gold) + ' more gold'
                        : buy?.offerId === offer.id && buy.wishId === w.id
                          ? 'Confirm · ' + offer.price + ' gold'
                          : 'Add a copy'}
                    </button>
                  )}
                </div>
              ))}
              <h3>Relics</h3>
              {!view.relics.length && <p>Win a set to collect a relic.</p>}
              {view.relics.map((r) => (
                <p key={r.id}>
                  <b>{r.name}</b>
                  <br />
                  {r.text}
                </p>
              ))}
            </Modal>
          )}
          {view.paused && (
            <div className="paused">
              <div className="paper stamp">
                <h2>
                  <CutType>Game paused</CutType>
                </h2>
                Waiting for all phones to reconnect.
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
    spin: 'Spinning the wheel',
    wish: sideName(v.winner) + (v.winner === 'humans' ? ' are choosing wishes' : ' is choosing a wish'),
    partner: 'Choosing partners',
    reveal: 'Wishes revealed',
    vote: 'Choosing a modifier',
    relic: 'Choosing relics',
    handoff: v.genieName + ' is the Genie',
    victory: v.genieName + ' wins!',
    playing: '',
    ready: '',
  }[v.phase]
  return (
    <div className="idle">
      <Mascot kind={v.phase === 'victory' ? 'palace' : v.phase === 'wish' ? 'tiger' : 'oracle'} />
      <h2>{v.phase === 'handoff' || v.phase === 'victory' ? title : <CutType>{title}</CutType>}</h2>
      <p>{v.phase === 'victory' ? 'Everyone else has an orange head.' : 'Watch the game board.'}</p>
    </div>
  )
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
  if (p.locked)
    return (
      <div className="idle">
        <Check size={62} />
        <h2>
          <CutType>Locked in!</CutType>
        </h2>
        <p>Waiting for the others.</p>
        <Countdown now={now} until={v.until} />
      </div>
    )
  return (
    <div className="choices">
      <header>
        <span className="eyebrow">
          {p.title ??
            (v.phase === 'vote'
              ? games[v.game].title
              : v.phase === 'relic'
                ? 'Set won'
                : 'Pick ' + p.picks + ' of ' + p.items.length)}
        </span>
        <Countdown now={now} until={v.until} />
      </header>
      <h2>
        <CutType>
          {v.phase === 'wish'
            ? p.picks === 2
              ? 'Pick two wishes'
              : 'Make a wish'
            : v.phase === 'vote'
              ? v.genie === v.player.id
                ? 'Pick your perk'
                : 'Vote for a perk'
              : v.phase === 'partner'
                ? 'Choose a partner'
                : 'Take a relic'}
        </CutType>
      </h2>
      {v.phase === 'partner' && <p>Choose one other player for the rest of the match.</p>}
      {p.items[0]?.rarity === 'head' && (
        <div className="head-explainer">
          <Mascot />
          <p>
            At zero IQ, every wish gives you a head. Your IQ stays at zero until you become Genie. If play
            continues, pick two next time.
          </p>
        </div>
      )}
      <div className="cards" key={p.id}>
        {p.items.map((item, i) => (
          <button
            key={i}
            className={'pick ' + (item.wingdings ? 'symbols ' : '') + (item.rarity ?? '')}
            aria-pressed={slots.includes(i)}
            onClick={() => select(i)}
          >
            <span className="slot">{slots.includes(i) ? <Check size={20} /> : i + 1}</span>
            <span>
              {item.rarity && item.rarity !== 'head' && <small>{item.rarity}</small>}
              <b>{item.name}</b>
              {item.text && item.rarity !== 'head' && <span>{item.text}</span>}
            </span>
          </button>
        ))}
      </div>
      {p.items.length > 3 && (
        <div className="selection-note" aria-live="polite">
          {slots.length
            ? 'Selected ' + (slots[0] + 1) + ' of ' + p.items.length
            : 'Scroll to see all ' + p.items.length + (v.phase === 'partner' ? ' players' : ' cards')}
        </div>
      )}
      <button className="action" disabled={slots.length !== p.picks} onClick={() => send(slots, true)}>
        <WandSparkles /> Confirm{' '}
        {v.phase === 'partner'
          ? 'partner'
          : v.phase === 'vote'
            ? 'perk'
            : v.phase === 'relic'
              ? 'relic'
              : p.picks === 2
                ? 'wishes'
                : 'wish'}
      </button>
    </div>
  )
}
