import { isMask, maskStyle, moodOf, type Mask } from './genie/selection'
import { GenieArt } from './GenieArt'
import { stepGenieMotion } from './genie/timing'
import { GenieTrails } from './genie/GenieTrails'
import { useEffect, useEffectEvent, useReducer, useRef, useState, type ReactNode } from 'react'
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
import { games, readOptions } from './catalog'
import { Session } from './session'
import { isLive, isShowdown, record } from './messages'
import { validSize, createGame, minPlayers, maxPlayers } from './gameState'
import { applyRoster, lobbyStatus, type LobbySeat } from './lobby'
import type { MatchView } from './views'
import { Mascot, Modal, Star } from './common'
import { Arena } from './Arena'
import { CloudPalace } from './sky/CloudPalace'
import { Masthead, CutType } from './Lettering'
import { LobbyMusic } from './LobbyMusic'
import './host.css'

type Panel = Seat | 'rules' | 'network' | 'restart' | 'lobby'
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
  const [, refreshSeats] = useReducer((n) => n + 1, 0)
  const [active, setActive] = useState<MatchView>()
  const [room, setRoom] = useState('')
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<Panel>()
  const generation = useRef(0)
  const [starting, setStarting] = useState(false)
  const [full, setFull] = useState(false)
  const peers = useRef<LobbySeat[]>([])
  const [preview, setPreview] = useState<string>()
  const net = useRef<HostLink | undefined>(undefined)
  const session = useRef<Session | undefined>(undefined)
  const screen = useRef<HTMLDivElement>(null)
  const seats = peers.current
  const previewMask = seats.find((seat) => seat.id === preview)?.mask
  const canStart = validSize(seats.length) && seats.every((p) => p.connected) && !starting

  function lobbyUpdate() {
    const current = peers.current
    current.forEach(({ id, connected, mask }, index) => {
      if (connected)
        net.current?.send(id, {
          type: 'lobby',
          index,
          count: current.length,
          mask,
        })
    })
  }
  // Every heartbeat reports latency. Only the Connections panel displays it.
  const refreshMetrics = useEffectEvent(() => {
    if (panel === 'network') refreshSeats()
  })
  useEffect(() => {
    const host = createHost({
      lobby(room, origin) {
        setRoom(room.slice(0, 8))
        setLink(
          hosted ? location.origin + import.meta.env.BASE_URL + '#join=' + room : origin + '/join/' + room,
        )
      },
      error: setError,
      seats(next) {
        const { seats, changed } = applyRoster(peers.current, next)
        peers.current = seats
        if (!changed) return refreshMetrics()
        if (session.current) {
          session.current.connections(new Set(seats.filter((p) => p.connected).map((p) => p.id)))
        } else lobbyUpdate()
        refreshSeats()
      },
      input(id, msg, delivery) {
        if (session.current) {
          session.current.input(id, msg)
          return
        }
        const seat = peers.current.find((p) => p.id === id)
        if (!seat?.connected || !record(msg)) return
        if (msg.type === 'sample') {
          if (typeof msg.tilt === 'number' && typeof msg.seq === 'number' && msg.seq > (seat.seq ?? 0)) {
            seat.seq = msg.seq
            seat.tilt = msg.tilt
          }
          return
        }
        if (delivery !== 'reliable') return
        if (msg.type === 'mask' && isMask(msg.mask)) {
          seat.mask = msg.mask
          lobbyUpdate()
        } else if (msg.type === 'buzz') seat.waves++
        else return
        setPreview(id)
        refreshSeats()
      },
    })
    net.current = host
    const timer = setInterval(() => session.current?.tick(), 50)
    const resized = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', resized)
    const close = () => host.close()
    window.addEventListener('pagehide', close)
    return () => {
      ++generation.current
      close()
      session.current?.dispose()
      clearInterval(timer)
      document.removeEventListener('fullscreenchange', resized)
      window.removeEventListener('pagehide', close)
    }
  }, [])
  async function start() {
    if (starting || (!active && !canStart)) return
    const attempt = ++generation.current
    setStarting(true)
    setPanel(undefined)
    setError('')
    try {
      const options = await readOptions()
      if (attempt !== generation.current) return
      const roster = peers.current
      if (!validSize(roster.length) || (!active && roster.some((p) => !p.connected)))
        throw Error('Waiting for all phones to connect.')
      const state = createGame(roster, options, { games })
      state.disconnected = roster.filter((seat) => !seat.connected).map((seat) => seat.id)
      const game = new Session(state, {
        roundScreens: true,
        screen: screen.current!,
        games,
        send: (...args) => net.current?.send(...args),
        changed: () => setActive(game.view()),
      })
      session.current?.dispose()
      session.current = game
      net.current?.lock(true)
      game.start()
    } catch (e) {
      if (attempt === generation.current)
        setError(e instanceof Error ? e.message : 'Unable to start the game.')
    } finally {
      if (attempt === generation.current) setStarting(false)
    }
  }
  function lobby() {
    ++generation.current
    setStarting(false)
    session.current?.dispose()
    session.current = undefined
    net.current?.lock(false)
    setPanel(undefined)
    setError('')
    lobbyUpdate()
    setActive(undefined)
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
            <GenieTrails seats={seats.length} mask={previewMask} />
            <QR link={link} point mask={previewMask} />
            <div className="composition">
              <Mascot kind="palace" followMouse mask={previewMask} />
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
                  <GenieArt part="palm" mask={previewMask} />
                  <span className="cuff" />
                </span>
                {Array.from({ length: maxPlayers }, (_, i) => {
                  const seat = seats[i]
                  return seat ? (
                    <div
                      className={'seated' + (seat.connected ? '' : ' away')}
                      key={seat.id}
                      title={seat.name}
                    >
                      {seat.waves > 0 && (
                        <span key={seat.waves} className="wave">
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
            <span role="status">{lobbyStatus(seats)}</span>
          </footer>
        </CloudPalace>
      )}
      <Arena game={active} screen={screen} rematch={canStart ? start : undefined} lobby={lobby} />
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
              <p>
                Join with {minPlayers}–{maxPlayers} phones. Watch the big screen and play on your phone.
              </p>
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
                      : 'Touch mode works for every game. Start a new HTTPS server with a trusted certificate for motion controls.'}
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
                  {p.route} · {p.waves} {p.waves === 1 ? 'wave' : 'waves'}
                  {p.tilt !== undefined && ' · ' + Math.round(p.tilt) + '°'}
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
