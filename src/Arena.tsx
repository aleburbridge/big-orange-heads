import { HashBrown } from './HashBrown'
import { moodOf } from './genie/selection'
import { GenieArt } from './GenieArt'
import { prepareShowdown, showdownTitle } from './showdown'
import { useEffect, useRef, type CSSProperties, type Ref } from 'react'
import { RoundPanel } from './RoundPanel'
import { CloudPalace } from './sky/CloudPalace'
import { GenieName } from './GenieName'
import { Scoreboard } from './Scoreboard'
import { Gem, Flame, RotateCcw, House } from 'lucide-react'
import { CutType } from './Lettering'
import { Sticker, Mascot, Countdown, sideName } from './common'
import type { MatchView } from './views'
import { flightMs, isLive, isShowdown, isReady } from './messages'
import { games } from './catalog'
import { wheelIds } from './options'
import { wheelClicks, wheelSpin } from './wheel'
import './arena.css'
import './flight.css'

function Wheel({ game: g }: { game: MatchView }) {
  const ref = useRef<HTMLDivElement>(null)
  const pointer = useRef<HTMLDivElement>(null)
  const ids = wheelIds(games, g.wheel)
  const step = 360 / ids.length
  const halfAngle = (step * Math.PI) / 360
  const offset = 50 * Math.tan(halfAngle)
  // Fit two-line names at the narrow, inner edge of the label.
  const labelWidth = 55 * Math.tan(halfAngle) + '%'
  const { spinSeconds } = g.wheel
  const { now, until, paused } = g
  const winner = ids.indexOf(g.game)
  useEffect(() => {
    let frame: number
    let stopClicks: (() => void) | undefined
    const ms = spinSeconds * 1000
    const { pose, contacts } = wheelSpin(step, winner, ms)
    const elapsed = () => Math.max(0, ms - (until - now()))
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    function draw() {
      const time = still.matches ? ms : elapsed()
      const { angle, kick } = pose(time)
      ref.current?.style.setProperty('--spin', angle + 'deg')
      pointer.current?.style.setProperty('--kick', kick + 'deg')
      if (!paused && time < ms) frame = requestAnimationFrame(draw)
    }
    function stop() {
      cancelAnimationFrame(frame)
      stopClicks?.()
      stopClicks = undefined
    }
    function turn() {
      stop()
      if (document.hidden) return
      draw()
      if (!paused && !still.matches) stopClicks = wheelClicks(contacts, elapsed)
    }
    still.addEventListener('change', turn)
    document.addEventListener('visibilitychange', turn)
    turn()
    return () => {
      still.removeEventListener('change', turn)
      document.removeEventListener('visibilitychange', turn)
      stop()
    }
  }, [step, winner, spinSeconds, now, until, paused])
  return (
    <div className="wheel-rig">
      <div ref={pointer} className="pointer" />
      <div ref={ref} className="wheel">
        {ids.map((key, i) => (
          <div
            key={key}
            className="wedge"
            style={
              {
                '--slice': step * (i + 0.5) + 'deg',
                clipPath: 'polygon(50% 100%,' + (50 - offset - 0.25) + '% 0,' + (50 + offset + 0.25) + '% 0)',
              } as CSSProperties
            }
          >
            <b style={{ width: labelWidth }}>
              <CutType>{games[key].wheelLabel ?? games[key].title}</CutType>
            </b>
          </div>
        ))}
        {ids.map((key, i) => (
          <i key={key} className="wheel-peg" style={{ rotate: step * i + 'deg' }} />
        ))}
      </div>
    </div>
  )
}
function titleOf(g: MatchView) {
  return isShowdown(g.phase) ? showdownTitle : games[g.game].title
}

function Stage({ game: g }: { game: MatchView }) {
  useEffect(() => {
    if (g.phase === 'showdownReady') prepareShowdown()
  }, [g.phase])
  const title = titleOf(g)
  const setWon = g.target > 1 && Math.max(g.genieWins, g.humanWins) === g.target
  const result = sideName(g.winner) + (setWon ? ' won the set' : ' won the round')
  const person = g.genieName
  const choice = g.locks.size > 0
  return (
    <div className={'stage stage-' + g.phase}>
      {g.phase === 'spin' && (
        <div className="draw">
          <div className="barker">
            <Mascot mask={g.genieMask} mood={moodOf(g)} kind="palace" />
            <p>
              <Gem /> {person} is Genie
            </p>
          </div>
          <Wheel game={g} />
        </div>
      )}
      {isReady(g.phase) && (
        <>
          <div className="playbill" aria-hidden="true">
            <Sticker mask={g.genieMask} game={isShowdown(g.phase) ? 'showdown' : g.game} />
          </div>
          <div className="announcement">
            <h1>
              <CutType stock="sky">{title}</CutType>
            </h1>
            {isShowdown(g.phase) ? (
              <p>Last one standing becomes Genie.</p>
            ) : (
              games[g.game].instructions && <p>{games[g.game].instructions}</p>
            )}
            {isShowdown(g.phase) ? (
              <div className="advantage">
                <Gem /> {person} can throw metal balls.
              </div>
            ) : (
              g.readyCue && (
                <div className="advantage">
                  <Gem /> {g.readyCue}
                </div>
              )
            )}
            {g.modifier && (
              <b className="perk">
                <Flame /> {sideName(g.modifier.side)} · {g.modifier.label}
              </b>
            )}
            <strong>Tap “I’m ready” on your phone</strong>
          </div>
        </>
      )}
      {choice && (
        <>
          <Mascot
            mask={g.genieMask}
            mood={moodOf(g)}
            kind={
              g.phase === 'wish'
                ? 'wish'
                : g.phase === 'vote' && g.losingSide === 'humans'
                  ? 'human'
                  : 'palace'
            }
          />
          <div className="announcement">
            <div className="timed-head">
              <span className="tag">
                {g.phase !== 'vote' && g.winner === 'humans' && <HashBrown />}
                {g.phase === 'vote' ? title : result}
              </span>
              <Countdown now={g.now} until={g.until} />
            </div>
            <h1>
              <CutType stock="sky">
                {g.phase === 'vote'
                  ? g.losingSide === 'genie'
                    ? 'Genie, pick a perk'
                    : 'Humans, vote!'
                  : g.phase === 'partner'
                    ? 'Choose a partner'
                    : g.locks.size === g.players.length
                      ? 'Wishes & perks'
                      : 'Make a wish'}
              </CutType>
            </h1>
            {g.phase === 'partner' && <p>Partners stay together all game.</p>}
            {g.phase === 'wish' && g.summary && <p>{g.summary}</p>}
          </div>
        </>
      )}
      {g.phase === 'reveal' && (
        <>
          <div className="wishing-lamp" aria-hidden="true">
            <GenieArt part="smoke" mask={g.genieMask} />
            <GenieArt part="lamp" />
          </div>
          <div className="announcement">
            <h1>
              <CutType stock="sky">Wishes granted</CutType>
            </h1>
            <div className="reveal">
              {g.reveal.map((entry, i) => (
                <div key={i} style={{ animationDelay: i * 35 + 'ms' }}>
                  <b>{entry.name}</b>
                  <span>{entry.cards.join(' + ')}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      {g.phase === 'handoff' && (
        <>
          <Mascot mask={g.genieMask} mood={moodOf(g)} kind="palace" />
          <div className="announcement">
            <span className="tag">
              <Gem /> New Genie
            </span>
            <h1>
              <GenieName>{person}</GenieName>
            </h1>
          </div>
        </>
      )}
    </div>
  )
}

// Keep the mount point stable while a game draws behind the entrance and result screens.
export function Arena({
  game,
  screen,
  rematch,
  lobby,
}: {
  game?: MatchView
  screen: Ref<HTMLDivElement>
  rematch?: () => void
  lobby: () => void
}) {
  return (
    <div hidden={!game} className="match">
      {game?.phase === 'victory' ? (
        <CloudPalace movable={false}>
          <div className="victory">
            <Mascot mask={game.genieMask} mood={moodOf(game)} kind="palace" />
            <div>
              <h1>
                {game.genieName} <CutType stock="sky">wins!</CutType>
              </h1>

              <div className="replay">
                <button className="action" disabled={!rematch} onClick={rematch}>
                  <RotateCcw /> <span>Rematch</span>
                </button>
                <button className="action secondary" onClick={lobby}>
                  <House /> <span>Lobby</span>
                </button>
              </div>
            </div>
          </div>
        </CloudPalace>
      ) : (
        game && <Scene game={game} />
      )}
      <div
        className="game-screen"
        role="region"
        aria-label={game && titleOf(game)}
        ref={screen}
        hidden={!isLive(game?.phase) && !game?.cue}
      />
    </div>
  )
}

function Scene({ game: g }: { game: MatchView }) {
  const flight = g.cue?.kind === 'enter' || g.cue?.kind === 'return' ? g.cue.kind : undefined
  // Keep the Ready artwork mounted while the field appears behind it.
  // Show the result while winners choose. The match records the point after the reveal.
  const scene: MatchView =
    flight === 'enter'
      ? { ...g, phase: isShowdown(g.phase) ? 'showdownReady' : 'ready' }
      : g.phase === 'wish' || g.phase === 'partner'
        ? {
            ...g,
            genieWins: g.genieWins + Number(g.winner === 'genie'),
            humanWins: g.humanWins + Number(g.winner === 'humans'),
          }
        : g
  const palace = flight || (!g.cue && !isLive(g.phase))
  return (
    <>
      {palace && (
        <div
          className="round-palace"
          data-flight={flight}
          data-paused={g.paused || undefined}
          inert={!!flight}
          style={{ '--flight': flightMs + 'ms' } as CSSProperties}
        >
          <CloudPalace movable={!flight && isReady(g.phase) && !g.paused}>
            <Stage key={scene.phase} game={scene} />
            {(isReady(scene.phase) || scene.locks.size > 0) && <Scoreboard game={scene} />}
          </CloudPalace>
        </div>
      )}
      {g.cue && <RoundPanel cue={g.cue} mask={g.genieMask} />}
      {g.paused && (
        <div className="paused">
          <div className="paper stamp">
            <h2>
              <CutType>Game paused</CutType>
            </h2>
            <p>Waiting for {g.waiting.map((p) => p.name).join(', ')}</p>
            <p>Reopen your tab or scan the code in Connections.</p>
          </div>
        </div>
      )}
    </>
  )
}
