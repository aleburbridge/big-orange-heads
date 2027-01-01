import { requestSensors } from './motion/access'
import { HashBrown } from './HashBrown'
import { maskStyle, moodOf } from './genie/selection'
import { useEffect, useState } from 'react'
import { ArrowRight, Backpack, Check, Gem, RotateCcw, Smartphone } from 'lucide-react'
import { savedName } from './net'
import { games } from './catalog'
import { maxPlayers } from './gameState'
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
import { Sticker, Mascot, sideName, Scrap } from './common'
import { Masthead, CutType } from './Lettering'
import './phone.css'
import { Choices, WishBook } from './Choices'

export function Controller(props: ControllerProps) {
  const [motionStatus, setMotionStatus] = useState('Enable motion')
  function enableSensors() {
    setMotionStatus('Checking motion…')
    void requestSensors().then(setMotionStatus)
  }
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
              send({ type: 'buzz' })
              setWaves((n) => n + 1)
            }}
          >
            <Mascot key={waves} kind="palace" />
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
          <button className="motion-access" onClick={enableSensors} aria-live="polite">
            {motionStatus}
          </button>
          <span className="admission">
            Seat {lobby.index + 1} · {lobby.count}/{maxPlayers}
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
