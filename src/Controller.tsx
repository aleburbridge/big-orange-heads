import { HashBrown } from './HashBrown'
import { maskStyle, moodOf } from './genie/selection'
import { useEffect, useState } from 'react'
import { ArrowRight, Backpack, Check, Gem, RotateCcw, Smartphone } from 'lucide-react'
import { savedName } from './net'
import { games } from './catalog'
import { maxPlayers } from './gameState'
import { usePhone, type ControllerProps } from './usePhone'
import { MaskPicker } from './MaskPicker'
import { GenieName } from './GenieName'
import { DepthScene, useDepthTilt } from './DepthScene'
import { Orrery } from './sky/Orrery'
import { StatIcon } from './StatIcon'
import { RoundPanel } from './RoundPanel'
import { showdownTitle, showdownReady } from './showdown'
import { isLive, isReady, isShowdown, type Snapshot } from './messages'
import { Sticker, Mascot, playSurface, Scrap } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'
import { Choices, WishBook } from './Choices'

export function Controller(props: ControllerProps) {
  const { room } = props
  const { root, lobby, match, name, setName, join, status, error, send } = usePhone(props)
  const view = match?.view
  const setup = match?.setup
  const prompt = view?.prompt
  const resumeName = room && !lobby && !view && !status ? savedName(room, true) : undefined
  const [bag, setBag] = useState(false)
  const [waves, setWaves] = useState(0)
  useEffect(() => {
    setBag(false)
    root.current?.ownerDocument.defaultView?.scrollTo(0, 0)
  }, [view?.session, view?.player.id, view?.phase])
  const isGenie = view && view.genie === view.player.id
  const controlled = view && (isLive(view.phase) || isReady(view.phase))
  const phone = useDepthTilt<HTMLElement>(!bag && !view?.paused && (!view || isReady(view.phase)))
  return (
    <main
      {...(view && playSurface)}
      ref={phone}
      className="phone"
      style={maskStyle(view?.genieMask ?? lobby?.mask, moodOf(view))}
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
                <button
                  type="button"
                  className="action secondary"
                  onClick={() => {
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
          <span className="admission">
            Seat {lobby.index + 1} · {lobby.count}/{maxPlayers}
          </span>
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
                  <Gem size={17} /> Genie · {view.hearts} ♥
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
                  · <StatIcon stat="iq" /> {view.player.iq}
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
          {controlled && <RoundTitle view={view} />}
        </>
      )}
      <div className="phone-root" hidden={!controlled} inert={!!view?.cue || view?.paused} ref={root} />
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
            <RoundPanel cue={view.cue} mask={view.genieMask} phone ball={view.ball} />
          ) : prompt ? (
            <Choices
              key={prompt.id + (view.paused ? '/paused' : '/live')}
              view={view}
              prompt={prompt}
              now={match.now}
              send={(slots, confirm) => send({ type: 'choice', id: prompt.id, slots, confirm })}
            />
          ) : (
            !controlled && <Idle view={view} />
          )}
          {bag && <WishBook view={view} close={() => setBag(false)} />}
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
  const temple = view.game === 'templeRun'
  const showdown = isShowdown(view.phase)
  const game = games[view.game]
  const title = temple ? 'Temple Run' : showdown ? showdownTitle : game.title
  if (isLive(view.phase)) return <h2 className="read-title">{title}</h2>
  const isGenie = view.genie === view.player.id
  const { landscape, instructions } = temple
    ? {
        landscape: false,
        instructions: isGenie
          ? 'Choose a runner to drop an anvil every 8 seconds.'
          : 'Race to the fish. Swipe sideways to steer, up to jump, down to roll under arrows and anvils.',
      }
    : showdown
      ? showdownReady(isGenie)
      : {
          landscape: game.phoneReady?.landscape,
          instructions: game.phoneReady?.[isGenie ? 'genie' : 'humans'] ?? game.instructions,
        }
  return (
    <div className="phone-title">
      <DepthScene>
        {showdown && !temple ? (
          <Mascot mask={view.genieMask} mood={moodOf(view)} kind={isGenie ? 'palace' : 'tiger'} />
        ) : (
          <Sticker mask={view.genieMask} game={view.game} />
        )}
      </DepthScene>
      <h2>
        <CutType stock="sky">{title}</CutType>
      </h2>
      {instructions && (
        <p>
          {view.ball && <strong>You’re ball {view.ball}. </strong>}
          {instructions}
        </p>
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
      {view.twist && (
        <div className="perk">
          {view.twist.name} · {view.twist.text}
        </div>
      )}
    </div>
  )
}

function Idle({ view: v }: { view: Snapshot }) {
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
    </div>
  )
}
