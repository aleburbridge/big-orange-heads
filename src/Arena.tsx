import { WishPaper } from './WishPaper'
import { IqMeters } from './IqMeters'
import { hoverMs, slamMs } from './iqRecap'
import { HeartLoss, prepareHeartLoss } from './HeartLoss'
import { HeadReveal } from './HeadReveal'
import {
  playPauseSound,
  playShowdownMusic,
  playVictory,
  prepareShowdownMusic,
  prepareVictory,
} from './hostAudio'
import { HashBrown } from './HashBrown'
import { moodOf } from './genie/selection'
import { prepareShowdown, showdownTitle } from './showdown'
import {
  Component,
  createContext,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ContextType,
  type CSSProperties,
  type Ref,
} from 'react'
import { RoundPanel } from './RoundPanel'
import { CloudPalace } from './sky/CloudPalace'
import { Confetti, GenieName } from './GenieName'
import { Scoreboard } from './Scoreboard'
import { Flame } from 'lucide-react'
import { HandIcon } from './HandIcon'
import { CutType } from './Lettering'
import { Sticker, Mascot, Countdown, sideName } from './common'
import type { MatchView } from './views'
import { flightMs, isLive, isShowdown, isReady } from './messages'
import { games } from './catalog'
import './arena.css'
import './flight.css'

// The entry point can supply a moving playbill without coupling the stage to the demo table.
export const ReadyIllustration = createContext<ComponentType<{ game: MatchView }> | null>(null)

// A missing preview chunk or failed renderer must leave the room and Ready controls intact.
class Playbill extends Component<{ game: MatchView }> {
  static contextType = ReadyIllustration
  declare context: ContextType<typeof ReadyIllustration>
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    const { game: g } = this.props
    const Illustration = !this.state.failed && this.context
    return (
      <div
        className={Illustration ? 'playbill preview' : 'playbill still'}
        data-game={g.game}
        aria-hidden="true"
      >
        {Illustration && (
          <Suspense fallback={null}>
            <Illustration game={g} />
          </Suspense>
        )}
        {(!Illustration || g.game !== 'horseRace') && <Sticker mask={g.genieMask} game={g.game} />}
      </div>
    )
  }
}

function titleOf(g: MatchView) {
  return g.game === 'templeRun'
    ? 'Temple Run'
    : isShowdown(g.phase)
      ? showdownTitle
      : (games[g.game]?.title ?? 'Choose a game')
}

function Stage({ game: g }: { game: MatchView }) {
  useEffect(() => {
    if (g.phase === 'showdownReady' && g.game === 'bumperBalls') prepareShowdown()
  }, [g.phase])
  const title = titleOf(g)
  const result = sideName(g.winner) + ' won the round'
  const person = g.genieName
  const choice = g.locks.size > 0
  return (
    <div className={'stage stage-' + g.phase}>
      {isReady(g.phase) && (
        <div className="playbill-layout">
          <Playbill key={g.roundId} game={g} />
          <div className="announcement">
            {g.game === 'horseRace' && (
              <>
                <span className="butterfly" aria-hidden="true" />
                <span className="butterfly" aria-hidden="true" />
              </>
            )}
            <h1>
              <CutType stock="sky">{title}</CutType>
            </h1>
            {g.twist && (
              <b className="perk">
                <Flame /> {g.twist.text}
              </b>
            )}
          </div>
        </div>
      )}
      {choice && (
        <>
          <Mascot mask={g.genieMask} mood={moodOf(g)} kind={g.phase === 'wish' ? 'wish' : 'palace'} />
          <div className="announcement">
            <div className="timed-head">
              <span className="tag">
                {g.phase === 'wish' ? (
                  <>
                    {g.winner === 'humans' && <HashBrown />}
                    {result}
                  </>
                ) : (
                  <>
                    <HandIcon name="shadedGem" />
                    {person} is Genie
                  </>
                )}
              </span>
              <Countdown now={g.now} until={g.until} />
            </div>
            <h1>
              <CutType stock="sky">
                {g.phase === 'game' ? 'Choose a game' : g.phase === 'twist' ? 'Pick a twist' : 'Make a wish'}
              </CutType>
            </h1>
            {g.phase === 'wish' ? (
              <>
                {g.summary && <p>{g.summary}</p>}
                <strong>Everyone picks on their phone</strong>
              </>
            ) : (
              <>
                <p>{g.phase === 'twist' ? title : 'One game for the whole reign'}</p>
                <strong>{person}, choose on your phone</strong>
              </>
            )}
          </div>
        </>
      )}
      {g.phase === 'reveal' && (
        <>
          <Mascot mask={g.genieMask} mood={moodOf(g)} kind="palace" />
          <div className="announcement">
            <h1>
              <CutType stock="sky">Wishes granted</CutType>
            </h1>
            <div className="reveal">
              {g.reveal.map((entry, i) => (
                <div key={i} style={{ animationDelay: i * 35 + 'ms' }}>
                  <b>{entry.name}</b>
                  <span className="grants">
                    {entry.cards.map(({ name, rarity }, slot) => (
                      <WishPaper key={slot} className="grant" rarity={rarity}>
                        {name}
                      </WishPaper>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      {g.phase === 'handoff' && (
        <>
          <Mascot mask={g.genieMask} mood={moodOf(g)} kind="handoff" face={g.incomingFace} />
          <div className="announcement">
            <span className="tag">
              <HandIcon name="gem" /> New Genie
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

function VictoryCelebration({ game }: { game?: MatchView }) {
  const elapsed = useRef(0)
  const [burst, setBurst] = useState<string>()
  const banner = game?.cue?.kind === 'result' && !game.heartLoss && !game.iqRecap
  const finalWin = game?.phase === 'victory' && !game.newHeads
  const screen = finalWin ? game.id : banner ? game.roundId : undefined
  useEffect(() => {
    if (game?.id) prepareVictory()
  }, [game?.id])
  useLayoutEffect(() => {
    elapsed.current = 0
  }, [screen])
  useLayoutEffect(() => {
    if (screen && !game?.paused) return playVictory(elapsed, finalWin, () => setBurst(screen))
  }, [screen, finalWin, game?.paused])
  return screen && burst === screen ? <Confetti /> : null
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
  const paused = game?.paused
  const showdown = isShowdown(game?.phase) ? game?.roundId : undefined
  const playing = game?.phase === 'showdown' && !game.cue && !paused
  const musicElapsed = useRef(0)
  useEffect(() => {
    if (showdown) prepareShowdownMusic()
  }, [showdown])
  useLayoutEffect(() => {
    musicElapsed.current = 0
  }, [showdown])
  useLayoutEffect(() => {
    if (playing) return playShowdownMusic(musicElapsed)
  }, [showdown, playing])

  useEffect(() => {
    if (paused) return playPauseSound()
  }, [paused])

  return (
    <div
      hidden={!game}
      className="match"
      data-iq-entrance={game?.iqRecap?.at === 0 || undefined}
      style={{ '--iq-slam': slamMs + 'ms', '--iq-hover': hoverMs + 'ms' } as CSSProperties}
    >
      <VictoryCelebration game={game} />
      {game?.newHeads ? (
        <HeadReveal key={game.id} players={game.newHeads} mask={game.genieMask} paused={game.paused} />
      ) : game?.phase === 'victory' ? (
        <CloudPalace movable={false}>
          <div className="victory" style={{ '--mask-tilt': game.victoryPose.tilt + 'deg' } as CSSProperties}>
            <Mascot mask={game.genieMask} mood={moodOf(game)} kind="palace" spin={game.victoryPose.spin} />
            <div>
              <h1>
                {game.genieName} <CutType stock="sky">wins!</CutType>
              </h1>

              <div className="replay">
                <button className="action" disabled={!rematch} onClick={rematch}>
                  <HandIcon name="restart" /> <span>Rematch</span>
                </button>
                <button className="action secondary" onClick={lobby}>
                  <HandIcon name="narrowHouse" /> <span>Lobby</span>
                </button>
              </div>
            </div>
          </div>
        </CloudPalace>
      ) : (
        game && <Scene game={game} />
      )}
      {game?.paused && (
        <div className="paused">
          <div className="paper stamp">
            <h2>
              <CutType>Game paused</CutType>
            </h2>
            <p>Waiting for {game.waiting.map((p) => p.name).join(', ')}</p>
            <p>Reopen your tab or scan the code in Connections.</p>
          </div>
        </div>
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
  const lost = g.cue?.kind === 'result' && g.cue.side === 'humans'
  useEffect(() => {
    if (lost) void prepareHeartLoss()
  }, [lost])
  const flight = g.cue?.kind === 'enter' || g.cue?.kind === 'return' ? g.cue.kind : undefined
  // Keep the Ready artwork mounted while the field appears behind it.
  const scene: MatchView =
    flight === 'enter' ? { ...g, phase: isShowdown(g.phase) ? 'showdownReady' : 'ready' } : g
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
          <CloudPalace showMoon={!isReady(scene.phase)} movable={!flight && isReady(g.phase) && !g.paused}>
            <Stage key={scene.phase} game={scene} />
            {(isReady(scene.phase) || scene.locks.size > 0) && <Scoreboard game={scene} />}
          </CloudPalace>
        </div>
      )}
      {g.heartLoss ? (
        <HeartLoss mask={g.genieMask} remaining={g.hearts} paused={g.paused} />
      ) : g.iqRecap ? (
        <IqMeters recap={g.iqRecap} game={g} />
      ) : (
        g.cue && <RoundPanel cue={g.cue} mask={g.genieMask} />
      )}
    </>
  )
}
