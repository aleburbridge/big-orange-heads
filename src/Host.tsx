import { unlockCountdown } from './hostAudio'
import { isMask, maskStyle, moodOf, masks, defaultMask, type Mask } from './genie/selection'
import { GenieArt } from './GenieArt'
import { stepGenieMotion } from './genie/timing'
import { GenieTrails } from './genie/GenieTrails'
import { showdownTitle } from './showdown'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  CircleHelp,
  Copy,
  Maximize,
  Minimize,
  RotateCcw,
  House,
  Wifi,
  X,
} from 'lucide-react'
import QRCode from 'qrcode'
import { createHost, type Seat, type HostLink } from './net'
import { readOptions } from './catalog'
import { record } from './messages'
import { Session } from './session'
import { isLive, isShowdown } from './messages'
import { createGame, maxPlayers, minPlayers, playerRange, validSize } from './gameState'
import { games } from './catalog'
import { Mascot, Modal, Star } from './common'
import { Arena } from './Arena'
import { CloudPalace } from './sky/CloudPalace'
import { Masthead, CutType } from './Lettering'
import { LobbyMusic } from './LobbyMusic'
import './host.css'

type Panel = Seat | 'rules' | 'network' | 'restart' | 'lobby'
type Signal = { hits: number; time: number; tilt?: number; seq?: number }
const hosted = import.meta.env.MODE === 'pages'
function QR({ link, point, mask }: { link: string; point?: boolean; mask?: Mask }) {
  const [src, setSrc] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (link)
      void QRCode.toDataURL(link, {
        width: 680,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#151318' },
      }).then(setSrc)
  }, [link])
  return (
    <div className="invitation">
      <h2>
        <CutType stock="book">Scan to join</CutType>
        {point && (
          <span aria-hidden="true" className="lobby-hand pointer-hand">
            <GenieArt part="point" mask={mask} />
            <span className="cuff" />
          </span>
        )}
      </h2>
      <div className="qr">
        {src ? <img src={src} alt="Scan this QR code with your phone" /> : <b>Opening room…</b>}
      </div>
      <p>
        <Wifi /> {hosted ? 'Same Wi-Fi works best' : 'Join on the same Wi-Fi'}
      </p>
      {!hosted && <small className="join-address">{link}</small>}
      <button
        className="copy"
        disabled={!link}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
          } catch {
            window.prompt('Copy this link', link)
          }
        }}
      >
        {copied ? (
          <>
            <Check /> Copied
          </>
        ) : (
          <>
            <Copy /> Copy join link
          </>
        )}
      </button>
    </div>
  )
}

export function Host({ lobbyActions }: { lobbyActions?: ReactNode }) {
  const [, render] = useState(0)
  const update = () => render((n) => n + 1)
  const [room, setRoom] = useState('')
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<Panel>()
  const generation = useRef(0)
  const [starting, setStarting] = useState(false)
  const [full, setFull] = useState(false)
  const peers = useRef<Seat[]>([])
  // Seats survive a dropped phone connection. Forget a choice only when its seat leaves.
  const choices = useRef(new Map<string, Mask>())
  const pendingStart = useRef(false)
  const signals = useRef(new Map<string, Signal>())
  const net = useRef<HostLink | undefined>(undefined)
  const session = useRef<Session | undefined>(undefined)
  const screen = useRef<HTMLDivElement>(null)
  const active = session.current?.view()
  const seats = peers.current
  const needed = minPlayers - seats.length
  const canStart = validSize(seats.length) && seats.every((p) => p.connected) && !starting

  function lobbyUpdate() {
    const current = peers.current
    const taken = new Set(choices.current.values())
    for (const { id } of current) {
      if (choices.current.has(id)) continue
      const mask = [defaultMask, ...(Object.keys(masks) as Mask[])].find((m) => !taken.has(m))!
      choices.current.set(id, mask)
      taken.add(mask)
    }
    current.forEach(({ id, connected }, index) => {
      if (connected)
        net.current?.send(id, {
          type: 'lobby',
          index,
          count: current.length,
          taken: [...taken].filter((mask) => mask !== choices.current.get(id)),
          canStart:
            index === 0 &&
            validSize(current.length) &&
            current.every((p) => p.connected) &&
            !pendingStart.current,
          mask: choices.current.get(id) ?? defaultMask,
        })
    })
  }
  useEffect(() => {
    document.addEventListener('click', unlockCountdown, { once: true })
    const host = createHost({
      lobby(room, origin) {
        setRoom(room.slice(0, 8))
        setLink(
          hosted ? location.origin + import.meta.env.BASE_URL + '#join=' + room : origin + '/join/' + room,
        )
      },
      error: setError,
      seats(next) {
        const was = peers.current
        const changed =
          was.length !== next.length ||
          next.some((seat, i) => seat.id !== was[i]?.id || seat.connected !== was[i]?.connected)
        for (const id of choices.current.keys())
          if (!next.some((p) => p.id === id)) choices.current.delete(id)
        peers.current = next
        if (changed) {
          next.forEach((p) => {
            if (!p.connected) signals.current.delete(p.id)
          })
          if (session.current)
            session.current.connections(new Set(next.filter((p) => p.connected).map((p) => p.id)))
          else lobbyUpdate()
        }
        update()
      },
      input(id, msg, delivery) {
        if (session.current) {
          session.current.input(id, msg)
          return
        }
        if (!record(msg)) return
        if (msg.type === 'start' && delivery === 'reliable' && peers.current[0]?.id === id) {
          void start()
          return
        }
        if (msg.type === 'mask' && delivery === 'reliable' && isMask(msg.mask)) {
          if (!peers.current.some((p) => p.id === id && p.connected)) return
          if (!Array.from(choices.current.values()).includes(msg.mask)) choices.current.set(id, msg.mask)
          lobbyUpdate()
          update()
          return
        }
        const signal = signals.current.get(id) ?? { hits: 0, time: 0 }
        if (msg.type === 'buzz' && delivery === 'reliable') {
          signal.hits++
          signal.time = performance.now()
          update()
        } else if (
          msg.type === 'sample' &&
          typeof msg.tilt === 'number' &&
          typeof msg.seq === 'number' &&
          msg.seq > (signal.seq ?? 0)
        ) {
          signal.seq = msg.seq
          signal.tilt = msg.tilt
        }
        signals.current.set(id, signal)
      },
    })
    net.current = host
    const timer = setInterval(() => session.current?.tick(), 50)
    const resized = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', resized)
    const close = () => host.close()
    window.addEventListener('pagehide', close)
    return () => {
      document.removeEventListener('click', unlockCountdown)
      close()
      session.current?.dispose()
      clearInterval(timer)
      document.removeEventListener('fullscreenchange', resized)
      window.removeEventListener('pagehide', close)
    }
  }, [])
  async function start() {
    const rosterNow = peers.current
    if (
      pendingStart.current ||
      (!session.current && (!validSize(rosterNow.length) || rosterNow.some((p) => !p.connected)))
    )
      return
    pendingStart.current = true
    if (!session.current) lobbyUpdate()
    const attempt = ++generation.current
    setStarting(true)
    setPanel(undefined)
    setError('')
    try {
      const options = await readOptions()
      if (attempt !== generation.current) return
      const roster = peers.current.map(({ id, name, connected }) => ({
        id,
        name,
        connected,
        mask: choices.current.get(id) ?? defaultMask,
      }))
      if (!validSize(roster.length) || (!active && roster.some((p) => !p.connected)))
        throw Error('Waiting for all phones to connect.')
      const game = new Session(createGame(roster, options, { games }), {
        roundScreens: true,
        screen: screen.current!,
        games,
        send: (...args) => net.current?.send(...args),
        changed: update,
      })
      session.current?.dispose()
      session.current = game
      net.current?.lock(true)
      game.start()
      game.connections(new Set(roster.filter((p) => p.connected).map((p) => p.id)))
    } catch (e) {
      if (attempt === generation.current)
        setError(e instanceof Error ? e.message : 'Unable to start the game.')
    } finally {
      if (attempt === generation.current) {
        pendingStart.current = false
        setStarting(false)
        if (!session.current) lobbyUpdate()
      }
    }
  }
  function lobby() {
    ++generation.current
    pendingStart.current = false
    setStarting(false)
    session.current?.dispose()
    session.current = undefined
    net.current?.lock(false)
    setPanel(undefined)
    setError('')
    lobbyUpdate()
    update()
  }
  const actions = { restart: () => setPanel('restart'), lobby: () => setPanel('lobby') }
  return (
    <main
      style={maskStyle(active?.genieMask, moodOf(active))}
      className={
        'host ' + (!active ? 'lobby-show' : isLive(active.phase) || active.cue ? 'live on-air' : 'live')
      }
    >
      <header className="topline">
        <div className="room-header">
          <div className="room-mark">
            <Star className="live-dot" />
            {active ? (
              <>
                <strong>Set {active.set}</strong>
                <i />
                {isShowdown(active.phase) ? 'Showdown' : 'Round ' + active.number}
              </>
            ) : room ? (
              'Room ' + room
            ) : (
              'Opening room…'
            )}
          </div>
          {!active && <small className="game-version">{import.meta.env.VITE_GAME_VERSION || 'v0.0.0'}</small>}
        </div>
        <nav>
          {!active && lobbyActions}
          {active?.phase === 'victory' ? null : !active ? (
            <button onClick={() => setPanel('rules')}>
              <CircleHelp /> <span>How to play</span>
            </button>
          ) : (
            <>
              <button onClick={actions.restart}>
                <RotateCcw /> <span>Restart</span>
              </button>
              <button onClick={actions.lobby}>
                <House /> <span>Lobby</span>
              </button>
            </>
          )}
          {!active && <LobbyMusic />}
          <button
            className="icon"
            aria-label="Connections"
            title="Connections"
            onClick={() => setPanel('network')}
          >
            <Wifi />
          </button>
          {active && document.fullscreenEnabled && (
            <button
              title="Fullscreen"
              aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
              className="icon"
              onClick={() =>
                void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
                  () => setError('Fullscreen is unavailable in this browser.'),
                )
              }
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </nav>
      </header>
      {error && (
        <div role="alert" className="error">
          {error}
          <button aria-label="Dismiss" onClick={() => setError('')}>
            <X />
          </button>
        </div>
      )}
      {!active && (
        <CloudPalace movable>
          <Masthead />
          <div className="hero">
            <GenieTrails seats={seats.length} mask={defaultMask} />
            <QR link={link} point mask={defaultMask} />
            <div className="composition">
              <Mascot kind="palace" followMouse mask={defaultMask} />
              <Star className="s1" />
              <Star className="s2" />
              <Star className="s3" />
              <Star className="s4" />
            </div>
            <aside className="seats">
              <h2>
                <CutType stock="book">Players</CutType>{' '}
                <span className="seat-count">
                  {seats.length}/{maxPlayers}
                </span>
              </h2>
              <div className="lineup">
                <span
                  aria-hidden="true"
                  className="lobby-hand palm-hand"
                  onTransitionStart={stepGenieMotion}
                  style={{ top: `calc(var(--seat-height) * ${seats.length})` }}
                >
                  <GenieArt part="palm" mask={defaultMask} />
                  <span className="cuff" />
                </span>
                {Array.from({ length: maxPlayers }, (_, i) => {
                  const seat = seats[i]
                  const hit = seat && signals.current.get(seat.id)
                  return seat ? (
                    <div
                      className={'seated' + (seat.connected ? '' : ' away')}
                      key={seat.id}
                      title={seat.name}
                    >
                      {hit && hit.hits > 0 && (
                        <span key={hit.hits} className="wave">
                          Hey!
                        </span>
                      )}
                      <span className="seat-no">{i + 1}</span>
                      <b>{seat.name}</b>
                      {!seat.connected && <small>Away</small>}
                      <button
                        aria-label={'Remove ' + seat.name}
                        title="Remove player"
                        onClick={() => setPanel(seat)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="empty" key={i}>
                      <span className="seat-no">{i + 1}</span>
                    </div>
                  )
                })}
              </div>
            </aside>
          </div>
          <footer className="players">
            <button className="action start" disabled={!canStart} onClick={start}>
              <CutType>{starting ? 'Starting' : 'Start game'}</CutType> <ArrowRight />
            </button>
            <span role="status">
              {seats.length === 0
                ? `${playerRange} players · One phone each`
                : needed > 0
                  ? `${needed} more ${needed === 1 ? 'player' : 'players'} needed`
                  : seats.some((s) => !s.connected)
                    ? 'Waiting for disconnected phones'
                    : null}
            </span>
          </footer>
        </CloudPalace>
      )}
      <div hidden={!active} className="match">
        {active && <Arena game={active} start={start} lobby={lobby} canStart={canStart} />}
        <div
          className="game-screen"
          role="region"
          aria-label={active && (isShowdown(active.phase) ? showdownTitle : games[active.game].title)}
          ref={screen}
          hidden={!isLive(active?.phase) && !active?.cue}
        />
      </div>
      {panel && (
        <Modal
          title={
            typeof panel === 'object'
              ? 'Remove player?'
              : panel === 'rules'
                ? 'How to play'
                : panel === 'network'
                  ? 'Connections'
                  : panel === 'restart'
                    ? 'Start over?'
                    : 'Return to lobby?'
          }
          close={() => setPanel(undefined)}
        >
          {typeof panel === 'object' ? (
            <>
              <p>
                Remove <b>{panel.name}</b> from the lobby? They can scan the code to join again.
              </p>
              <button
                className="action"
                onClick={() => {
                  net.current?.remove(panel.id)
                  setPanel(undefined)
                }}
              >
                <span>Remove seat</span>
              </button>
            </>
          ) : panel === 'rules' ? (
            <div className="rules">
              <h3>One Genie against the humans</h3>
              <p>Join with {playerRange} phones. Watch the big screen and play on your phone.</p>
              <p>
                <b>Win a round</b> to choose a wish. In best-of-three sets, the losing side picks a perk for
                the next round. One-off games skip perks.
              </p>
              <p>
                <b>Protect your IQ.</b> The less you have, the harder wishes are to read. At zero, a human’s
                next wish becomes a big orange head.
              </p>
              <p>
                <b>Only the Genie can win.</b> Turn every human into an orange head. Humans can steal the role
                by reaching 100 shared Genieousness and winning the showdown. Each set win earns humans 25
                Genieousness or the Genie 3 Humanity for Pachinko.
              </p>
              <p>Keep hold of your phone. Every throw is virtual.</p>
              <button className="action" onClick={() => setPanel(undefined)}>
                <span>Got it</span> <Check />
              </button>
            </div>
          ) : panel === 'network' ? (
            <div className="connections">
              <div className="connection-info">
                <p>
                  Room <b>{room}</b>
                </p>
                <p className="join-link">{link}</p>
                <p>Keep this tab open. Refreshing it ends the session.</p>
                <p>
                  {hosted
                    ? 'Join with the link or scan the code.'
                    : link.startsWith('https:')
                      ? 'Motion controls require a certificate trusted by each phone. Touch is always available.'
                      : 'Phone Throw needs motion. Use trusted HTTPS or missed lifts will time out.'}
                </p>
                {!seats.length && <p>No phones connected yet.</p>}
              </div>
              {active && <QR link={link} />}
              {seats.map((p) => (
                <p key={p.id} className="network-row">
                  <b>
                    {p.name} · {p.rtt === null ? '—' : p.rtt + ' ms RTT'}
                  </b>
                  <br />
                  {p.route} · {signals.current.get(p.id)?.hits ?? 0} waves{' '}
                  {signals.current.get(p.id)?.tilt != null
                    ? ' · ' + Math.round(signals.current.get(p.id)!.tilt!) + '°'
                    : ''}
                </p>
              ))}
            </div>
          ) : (
            <>
              <p>
                This ends the current game and clears all wishes and scores.{' '}
                {panel === 'restart'
                  ? 'Everyone keeps their seat.'
                  : 'You can add or remove players in the lobby.'}
              </p>
              {panel === 'restart' && !canStart && <p>The new game will wait for disconnected phones.</p>}
              <button
                className="action"
                onClick={panel === 'restart' ? start : lobby}
                disabled={panel === 'restart' && starting}
              >
                <span>{panel === 'restart' ? 'Restart game' : 'Return to lobby'}</span>
              </button>
            </>
          )}
        </Modal>
      )}
    </main>
  )
}
