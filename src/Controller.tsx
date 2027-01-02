import { HashBrown } from './HashBrown'
import { maskStyle, moodOf } from './genie/selection'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { HandIcon } from './HandIcon'
import { savedName } from './net'
import { minigames } from './catalog'
import { genieousnessPerReign, genieousnessPerWin, maxPlayers } from './gameState'
import { usePhone, type ControllerProps } from './usePhone'
import { useFullscreen } from './useFullscreen'
import { MaskPicker } from './MaskPicker'
import { GenieName } from './GenieName'
import { DepthScene, useDepthTilt } from './DepthScene'
import { Orrery } from './sky/Orrery'
import { RoundPanel } from './RoundPanel'
import { isLive, isReady, isShowdown, type Snapshot } from './messages'
import { IqText, Mascot, playSurface, Scrap, Sticker } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'
import { Choices, WishBook } from './Choices'

export function Controller(props: ControllerProps) {
  const { room } = props
  const { root, lobby, match, name, setName, join, status, error, send } = usePhone(props)
  const view = match?.view
  const fullscreen = useFullscreen(!!room && !!(lobby || view))
  function joinRoom(player: string, resume = false) {
    if (!player.trim()) return
    join(player, resume)
    // Keep the request in the same gesture as Join, after optional motion permission.
    void fullscreen.enterOnMobile()
  }
  const setup = match?.setup
  const prompt = view?.prompt
  const showBag = view && !isShowdown(view.phase)
  const resumeName = room && !lobby && !view && !status ? savedName(room, true) : undefined
  const [bag, setBag] = useState(false)
  const [waves, setWaves] = useState(0)
  useEffect(() => {
    setBag(false)
    root.current?.ownerDocument.defaultView?.scrollTo(0, 0)
  }, [view?.session, view?.player.id, view?.phase])
  const isGenie = view && view.genie === view.player.id
  const game = view && minigames[view.game]
  const headerCount =
    game?.countdown === 'phone-header' && view?.cue?.kind === 'countdown' ? view.cue : undefined
  const controlled = view && (isLive(view.phase) || isReady(view.phase))
  const phone = useDepthTilt<HTMLElement>(!bag && !view)
  return (
    <main
      {...(view && playSurface)}
      ref={phone}
      className="phone"
      style={maskStyle(view ? view.genieMask : lobby?.mask, moodOf(view))}
      data-genie={isGenie || undefined}
      data-game={view?.game}
      data-phase={view?.phase ?? (lobby ? 'lobby' : 'join')}
    >
      {(!view || !isReady(view.phase)) && <Orrery />}
      {fullscreen.prompt}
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
                joinRoom(name)
              }}
            >
              {resumeName && (
                <button type="button" className="action secondary" onClick={() => joinRoom(resumeName, true)}>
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
            taken={lobby.taken}
            selected={lobby.mask}
            choose={(mask) => send({ type: 'mask', mask })}
          />
          {lobby.index === 0 && (
            <button className="action" disabled={!lobby.canStart} onClick={() => send({ type: 'start' })}>
              <CutType>Start game</CutType>
            </button>
          )}
          <div className="seat-tools">
            <span className="admission">
              Seat {lobby.index + 1} · {lobby.count}/{maxPlayers}
            </span>
            {room && fullscreen.button}
          </div>
        </div>
      )}
      {view && (
        <>
          <header className="phone-bar" data-head={view.player.hasOrangeHead || undefined}>
            <Scrap face={view.player.face} kind={isGenie ? 'genie' : 'human'} />
            <strong>{view.player.name}</strong>
            <span className="role">
              {isGenie ? (
                <>
                  <HandIcon name="gem" />{' '}
                  {game?.ready.spectator ? 'Spectating' : 'Genie · ' + view.hearts + ' ♥'}
                </>
              ) : !view.genie && isReady(view.phase) ? (
                'Win to become Genie'
              ) : view.player.hasOrangeHead ? (
                'Orange head'
              ) : (
                <>
                  <HashBrown /> Human
                </>
              )}
              {!!view.genie && !isGenie && !isLive(view.phase) && (
                <>
                  {' '}
                  · <IqText value={view.player.iq} />
                  {view.iqChange !== undefined && view.iqChange !== 0 && (
                    <b className="iq-shift">
                      {' '}
                      ({view.iqChange > 0 ? '+' : ''}
                      {view.iqChange})
                    </b>
                  )}
                </>
              )}
              {!isLive(view.phase) && <b className="genieousness">{view.player.genieousness} Genieousness</b>}
            </span>
            {headerCount && <RoundPanel game={view.game} cue={headerCount} mask={view.genieMask} phone />}
            {showBag && (
              <button className="icon" onClick={() => setBag(true)} aria-label="My wishes">
                <HandIcon name="backpack" />
              </button>
            )}
          </header>
          {isLive(view.phase) && <RoundTitle view={view} />}
        </>
      )}
      <div className="phone-root" hidden={!controlled} inert={!!view?.cue || view?.paused} ref={root} />
      {view && (
        <>
          {isReady(view.phase) && !view.cue && (
            <ReadyPrompt view={view}>
              <button
                className="action ready-cta"
                data-selection-sound="ready"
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
            </ReadyPrompt>
          )}
          {headerCount ? null : view.cue ? (
            <RoundPanel
              game={view.game}
              cue={view.cue}
              mask={view.genieMask}
              genieResult={{ total: view.genieTotal }}
              phone
            />
          ) : prompt ? (
            <Choices
              key={prompt.id + (view.paused ? '/paused' : '/live')}
              view={view}
              prompt={prompt}
              now={match.now}
              send={(slots, confirm) => send({ type: 'choice', id: prompt.id, slots, confirm })}
            />
          ) : (
            !controlled && (
              <Idle
                view={view}
                spin={
                  isGenie && view.phase === 'victory'
                    ? () => send({ type: 'spin', session: view.session })
                    : undefined
                }
              />
            )
          )}
          {showBag && bag && <WishBook view={view} close={() => setBag(false)} />}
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
  const title = minigames[view.game].title
  return <h2 className="read-title">{title}</h2>
}

function ReadyPrompt({ view, children }: { view: Snapshot; children: ReactNode }) {
  const { landscape } = minigames[view.game].ready
  const rotate = landscape === 'all' || (landscape === 'humans' && view.genie !== view.player.id)
  return (
    <div className="ready-prompt">
      <div className="ready-moon" aria-hidden="true">
        <Sticker game={view.game} mask={view.genieMask} />
      </div>
      {children}
      {rotate && !view.ready && (
        <div className="rotate-phone">
          <span aria-hidden>
            <HandIcon name="turn" />
            <HandIcon name="phone" />
          </span>
          Hold your phone sideways
        </div>
      )}
    </div>
  )
}

function Idle({ view: v, spin }: { view: Snapshot; spin?: () => void }) {
  const title = {
    game: 'Genie is choosing a game',
    twist: 'Genie is picking a twist',
    wish: 'Make a wish',
    reveal: 'Wishes granted',
    handoff: '',
    victory: v.genieName + ' wins!',
    showdownReady: '',
    showdown: '',
    playing: '',
    ready: '',
  }[v.phase]
  const kind = v.phase === 'wish' || v.phase === 'handoff' ? v.phase : 'palace'
  return (
    <div className="idle" role="status">
      <DepthScene>
        <Mascot mask={v.genieMask} mood={moodOf(v)} kind={kind} face={v.incomingFace} />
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
      {(v.phase === 'handoff' || v.phase === 'victory') && (
        <strong>
          +{v.phase === 'handoff' ? genieousnessPerReign : genieousnessPerWin} Genieousness · {v.genieTotal}{' '}
          total
        </strong>
      )}
      {spin && (
        <button className="action spin" type="button" onClick={spin}>
          <HandIcon name="turn" />
          <span>Spin</span>
        </button>
      )}
    </div>
  )
}
