import { maskStyle, moodOf, portrait } from '../genie/selection'
import { showdownTitle } from '../showdown'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HandIcon } from '../HandIcon'
import { Arena } from '../Arena'
import { LobbyMusic } from '../LobbyMusic'
import { installButtonSounds, prepareCountdown, unlockRoundAudio } from '../hostAudio'
import { Controller } from '../Controller'
import { useFullscreen } from '../useFullscreen'
import { games, readOptions } from '../catalog'
import { MaskPicker } from '../MaskPicker'
import { Modal, playSurface, showdownLabel } from '../common'
import { DemoTable } from './table'
import { isReady, isShowdown } from '../messages'
import {
  geenScenario,
  showdownScenario,
  players,
  scenario,
  omegaArsenal,
  omegaWishes,
  omegaRunners,
} from './scenario'
import { headWish, midgame } from './midgame'
import type { GameState } from '../gameState'
import type { Options } from '../types'
import './demo.css'

const lobby = () => location.assign(import.meta.env.BASE_URL)

function initialDemo(settings: Options) {
  const params = new URLSearchParams(location.search)
  const preset = params.get('demo')
  if (preset === 'showdown') return showdownScenario(settings)
  if (preset === 'head') return headWish(settings)
  if (preset === 'midgame') return midgame(settings)
  if (preset === 'penguins') return scenario(settings, 'penguins')
  if (preset === 'geen') return geenScenario(settings, params)
  if (preset === 'reign') return scenario(settings, 'reign')
  if (preset === 'chess') return scenario(settings, 'asyncChess')
  if (preset === 'omega-runners') return omegaRunners(settings)
  if (preset === 'omega-arsenal') return omegaArsenal(settings)
  if (preset === 'omega-wishes') return omegaWishes(settings)
  if (preset === 'omega' || preset === 'heart') return scenario(settings, 'heartAttack')
  if (preset === 'temple') return scenario(settings, 'templeRun')
  return scenario(settings, 'horseRace')
}

export default function Demo() {
  const fullscreen = useFullscreen()
  const screen = useRef<HTMLDivElement>(null)
  const [body, setBody] = useState<HTMLElement>()
  const [options, setOptions] = useState<Options>()
  const [table, setTable] = useState<DemoTable>()
  const [error, setError] = useState('')
  const [picker, setPicker] = useState<'games' | 'masks'>()
  const [, render] = useState(0)
  const game = table?.game

  function start(state: GameState) {
    if (!screen.current) return
    setPicker(undefined)
    setTable(new DemoTable(screen.current, state, () => render((n) => n + 1)))
  }

  useEffect(() => {
    prepareCountdown()
    document.title = 'Demo · Big Orange Heads'
    void readOptions()
      .then((settings) => {
        setOptions(settings)
        start(initialDemo(settings))
      })
      .catch((e) => setError(String(e)))
  }, [])

  return (
    <main
      {...playSurface}
      onClickCapture={unlockRoundAudio}
      className="host live demo"
      style={maskStyle(game?.genieMask, moodOf(game))}
    >
      {body && <LobbyMusic game={game} demoPhone={body.ownerDocument} />}
      <header className="topline">
        <div className="room-mark">
          <HandIcon name="gamepad" /> Demo
          {game && (
            <small>
              {game.genie ? 'Reign ' + game.reign : 'Winner becomes Genie'} ·{' '}
              {isShowdown(game.phase) ? showdownLabel : 'Round ' + game.number}
            </small>
          )}
        </div>
        <nav>
          <button
            disabled={!game?.genie || !isReady(game.phase) || !!game?.cue}
            onClick={() => setPicker('masks')}
            aria-haspopup="dialog"
          >
            <img src={portrait(game?.genieMask)} alt="" />
            <span>Genie mask</span>
          </button>
          <button disabled={!game} onClick={() => setPicker('games')}>
            <HandIcon name="restart" /> <span>New demo</span>
          </button>
          <button onClick={lobby}>
            <HandIcon name="house" /> <span>Lobby</span>
          </button>
          {fullscreen.button}
        </nav>
      </header>
      {fullscreen.prompt}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <div className="demo-layout">
        <Arena
          screen={screen}
          game={game && table && isReady(game.phase) ? { ...game, ready: table.botSeats } : game}
          rematch={game && options ? () => start(scenario(options, game.game)) : undefined}
          lobby={lobby}
        />
        <aside className="demo-phone">
          <label>
            Play as
            <select
              value={table?.selected ?? players[0].id}
              disabled={!isReady(game?.phase) || !!game?.cue}
              onChange={(e) => table?.select(e.target.value)}
            >
              {(game?.players ?? players).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  disabled={!!game && isReady(game.phase) && game.ready.has(p.id)}
                >
                  {p.name}
                  {game?.genie === p.id ? ' · Genie' : ''}
                </option>
              ))}
            </select>
          </label>

          <iframe
            title="Demo controller"
            srcDoc="<!doctype html><html lang='en'><head></head><body></body></html>"
            onLoad={(e) => {
              // Keep the real controller's phone viewport, breakpoints and scrolling.
              const doc = e.currentTarget.contentDocument!
              doc.body.className = 'demo-controller'
              for (const style of document.querySelectorAll('style, link[rel="stylesheet"]'))
                doc.head.append(style.cloneNode(true))
              installButtonSounds(doc)
              setBody(doc.body)
            }}
          />
          {table && game && body && createPortal(<Controller key={game.id} connect={table.connect} />, body)}
        </aside>
      </div>
      {picker === 'masks' && table && game && (
        <Modal title="Genie mask" close={() => setPicker(undefined)}>
          <MaskPicker
            preview
            label={`Choose a mask for ${game.genieName}`}
            selected={game.genieMask}
            choose={(mask) => {
              setTable(table.withGenieMask(mask))
              setPicker(undefined)
            }}
          />
        </Modal>
      )}
      {picker === 'games' && options && (
        <Modal title="New demo" close={() => setPicker(undefined)}>
          <p>Choose a game to reset all four seats.</p>
          <div className="demo-games">
            <button className="action" onClick={() => start(showdownScenario(options))}>
              <span>{showdownTitle}</span>
            </button>
            <button className="action" onClick={() => start(scenario(options, 'templeRun'))}>
              <span>Temple Run</span>
            </button>
            <button className="action" onClick={() => start(scenario(options, 'reign'))}>
              <span>Full reign</span>
            </button>
            {Object.keys(games).map((id) => (
              <button className="action" key={id} onClick={() => start(scenario(options, id))}>
                <span>{games[id].title}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </main>
  )
}
