import { maskStyle, moodOf } from '../genie/selection'
import { showdownTitle } from '../showdown'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Gamepad2, House, RotateCcw } from 'lucide-react'
import { Arena } from '../Arena'
import { Controller } from '../Controller'
import { games, readOptions } from '../catalog'
import { Modal } from '../common'
import { DemoTable } from './table'
import { isReady, isLive, isShowdown } from '../messages'
import { showdownScenario, players, scenario, nakamaScenario } from './scenario'
import { midgame } from './midgame'
import type { GameState } from '../gameState'
import type { Options } from '../types'
import './demo.css'

const lobby = () => location.assign(import.meta.env.BASE_URL)

function initialDemo(settings: Options) {
  const preset = new URLSearchParams(location.search).get('demo')
  if (preset === 'showdown') return showdownScenario(settings)
  if (preset === 'nakama') return nakamaScenario(settings)
  if (preset === 'midgame') return midgame(settings)
  if (preset === 'penguins') return scenario(settings, 'penguins')
  if (preset === 'thing') return scenario(settings, 'thingThing')
  if (preset === 'temple') return scenario(settings, 'templeRun')
  return scenario(settings, 'horseRace')
}

export default function Demo() {
  const screen = useRef<HTMLDivElement>(null)
  const [body, setBody] = useState<HTMLElement>()
  const [options, setOptions] = useState<Options>()
  const [table, setTable] = useState<DemoTable>()
  const [error, setError] = useState('')
  const [picker, setPicker] = useState(false)
  const [, render] = useState(0)
  const game = table?.game

  function start(state: GameState) {
    if (!screen.current) return
    setPicker(false)
    setTable(new DemoTable(screen.current, state, () => render((n) => n + 1)))
  }

  // A standalone showdown has a placeholder wheel game. Replay the preset after the handoff.
  useEffect(() => {
    if (options && table?.standaloneShowdown && game?.phase === 'spin') start(showdownScenario(options))
  }, [options, table, game?.phase])

  useEffect(() => {
    document.title = 'Demo · Big Orange Heads'
    void readOptions()
      .then((settings) => {
        setOptions(settings)
        start(initialDemo(settings))
      })
      .catch((e) => setError(String(e)))
  }, [])

  return (
    <main className="host live demo" style={maskStyle(game?.genieMask, moodOf(game))}>
      <header className="topline">
        <div className="room-mark">
          <Gamepad2 /> Demo
          {game && (
            <small>
              Set {game.set} · {isShowdown(game.phase) ? 'Showdown' : 'Round ' + game.number}
            </small>
          )}
        </div>
        <nav>
          <button disabled={!game} onClick={() => setPicker(true)}>
            <RotateCcw /> New demo
          </button>
          <button onClick={lobby}>
            <House /> Lobby
          </button>
        </nav>
      </header>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <div className="demo-layout">
        <div className="match">
          {game && table && (
            <Arena
              game={isReady(game.phase) ? { ...game, ready: table.botSeats } : game}
              canStart
              start={() => options && start(scenario(options, game.game))}
              lobby={lobby}
            />
          )}
          <div hidden={!isLive(game?.phase) && !game?.cue} ref={screen} className="game-screen" />
        </div>
        <aside className="demo-phone">
          <label>
            Play as
            <select
              value={table?.selected ?? players[0].id}
              disabled={!isReady(game?.phase)}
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
              setBody(doc.body)
            }}
          />
          {table && game && body && createPortal(<Controller key={game.id} connect={table.connect} />, body)}
        </aside>
      </div>
      {picker && options && (
        <Modal title="New demo" close={() => setPicker(false)}>
          <p>Choose a game to reset all four seats.</p>
          <div className="demo-games">
            <button className="action" onClick={() => start(showdownScenario(options))}>
              {showdownTitle}
            </button>
            {Object.entries(games).map(([id, game]) => (
              <button className="action" key={id} onClick={() => start(scenario(options, id))}>
                {game.title}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </main>
  )
}
