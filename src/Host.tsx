import { lobbyJoinSound, prepareCountdown, unlockCountdown } from './hostAudio'
import { defaultMask, isMask, maskStyle, moodOf } from './genie/selection'
import { GenieArt } from './GenieArt'
import { stepGenieMotion } from './genie/timing'
import { GenieTrails } from './genie/GenieTrails'
import { useEffect, useEffectEvent, useReducer, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Maximize, Minimize, RotateCcw, House, Wifi, X } from 'lucide-react'
import { Connections, Invitation } from './RoomInfo'
import { createHost, type Seat, type HostLink } from './net'
import { games, readOptions } from './catalog'
import { Session } from './session'
import { isLive, isShowdown, record } from './messages'
import { validSize, createGame, maxPlayers, minPlayers } from './gameState'
import { applyRoster, hosted, lobbyStatus, type LobbySeat } from './lobby'
import type { MatchView } from './views'
import { Mascot, Modal, playSurface, Star } from './common'
import { Arena } from './Arena'
import { CloudPalace } from './sky/CloudPalace'
import { Masthead, CutType } from './Lettering'
import { LobbyMusic } from './LobbyMusic'
import './host.css'

type Panel = Seat | 'network' | 'restart' | 'lobby'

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
  const pendingStart = useRef(false)
  const net = useRef<HostLink | undefined>(undefined)
  const session = useRef<Session | undefined>(undefined)
  const screen = useRef<HTMLDivElement>(null)
  const seats = peers.current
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
          taken: current.filter((s) => s.id !== id).map((s) => s.mask),
          canStart:
            index === 0 &&
            !pendingStart.current &&
            validSize(current.length) &&
            current.every((s) => s.connected),
        })
    })
  }
  // Every heartbeat reports latency. Only the Connections panel displays it.
  const refreshMetrics = useEffectEvent(() => {
    if (panel === 'network') refreshSeats()
  })
  useEffect(() => {
    prepareCountdown()
    document.addEventListener('click', unlockCountdown, { once: true })
    const joinSound = lobbyJoinSound()
    const host = createHost({
      lobby(room, origin) {
        setRoom(room.slice(0, 8))
        setLink(
          hosted ? location.origin + import.meta.env.BASE_URL + '#join=' + room : origin + '/join/' + room,
        )
      },
      error: setError,
      seats(next) {
        const { seats, changed, joined } = applyRoster(peers.current, next)
        peers.current = seats
        if (!changed) return refreshMetrics()
        if (session.current) {
          session.current.connections(new Set(seats.filter((p) => p.connected).map((p) => p.id)))
        } else {
          lobbyUpdate()
          for (let i = 0; i < joined; i++) joinSound.play()
        }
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
          if (!peers.current.some((p) => p.mask === msg.mask)) seat.mask = msg.mask
          lobbyUpdate()
        } else if (msg.type === 'start' && peers.current[0] === seat) {
          void start()
          return
        } else if (msg.type === 'buzz') seat.waves++
        else return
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
      document.removeEventListener('click', unlockCountdown)
      joinSound.stop()
      ++generation.current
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
      (!session.current && (!validSize(rosterNow.length) || rosterNow.some((s) => !s.connected)))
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
      const roster = peers.current
      if (!validSize(roster.length) || (!session.current && roster.some((p) => !p.connected)))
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
    setActive(undefined)
  }
  const closePanel = () => setPanel(undefined)
  return (
    <main
      {...(active && playSurface)}
      style={maskStyle(active?.genieMask, moodOf(active))}
      className={
        'host ' +
        (!active
          ? 'lobby-show'
          : isLive(active.phase) || active.cue || active.newHeads
            ? 'live on-air'
            : 'live')
      }
    >
      <header className="topline">
        <div className="room-header">
          <div className="room-mark">
            <Star className="live-dot" />
            {active ? (
              <>
                <strong>Reign {active.reign}</strong>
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
          {active && active.phase !== 'victory' && (
            <>
              <button onClick={() => setPanel('restart')}>
                <RotateCcw /> <span>Restart</span>
              </button>
              <button onClick={() => setPanel('lobby')}>
                <House /> <span>Lobby</span>
              </button>
            </>
          )}
          {!active && <LobbyMusic />}
          {active && (
            <button
              className="icon"
              aria-label="Connections"
              title="Connections"
              onClick={() => setPanel('network')}
            >
              <Wifi />
            </button>
          )}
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
            <Invitation link={link} mask={defaultMask} openConnections={() => setPanel('network')} />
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
              <span className="seat-requirement">{minPlayers} players required</span>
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
      {panel === 'network' && (
        <Connections room={room} link={link} seats={seats} playing={!!active} close={closePanel} />
      )}
      {typeof panel === 'object' && (
        <Modal title="Remove player?" close={closePanel}>
          <p>
            Remove <b>{panel.name}</b> from the lobby? They can scan the code to join again.
          </p>
          <button
            className="action"
            onClick={() => {
              net.current?.remove(panel.id)
              closePanel()
            }}
          >
            <span>Remove seat</span>
          </button>
        </Modal>
      )}
      {(panel === 'restart' || panel === 'lobby') && (
        <Modal title={panel === 'restart' ? 'Start over?' : 'Return to lobby?'} close={closePanel}>
          <p>
            This ends the game and clears all wishes and scores.{' '}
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
        </Modal>
      )}
    </main>
  )
}
