import { STEP } from './pinball'
import { record } from '../messages'
import type { Game } from '../types'
import { arenaFrame, createArena, type ArenaView } from './arena'
import { boardFrame, createBoard, type BoardView } from './board'
import { arenaDisplay } from './view'
import { showdownTitle } from './phone'
import type { Showdown } from './types'

export { showdownTitle, showdownController, showdownReady } from './phone'
export { prepareShowdown } from './view'
export type Frame = { arena: ArenaView; board?: BoardView; time: number; epoch: number; genieSeat: number }
const coordinate = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1
export function startShowdown(s: Showdown): ReturnType<Game['start']> {
  const arena = createArena(s.players, s.genieId, s.random)
  const board = createBoard(s.humanity, s.random)
  const canvas = s.screen.ownerDocument.createElement('canvas')
  canvas.className = 'showdown-arena'
  canvas.width = canvas.height = 1100
  canvas.setAttribute('aria-label', showdownTitle + ' · last ball standing')
  s.screen.append(canvas)
  const display = arenaDisplay(canvas.getContext('2d')!)
  const genieSeat = 1 + s.players.findIndex((p) => p.id === s.genieId)
  let paused = false,
    stopped = false,
    elapsed = 0,
    frame = 0,
    lastSent = -Infinity,
    epoch = 0
  // Sequence numbers order fast steering against reliable releases. A pause invalidates old packets.
  const received = new Map<string, number>()
  function send(id: string, reliable = false) {
    const data: Frame = { arena: arenaFrame(arena.view), time: elapsed, epoch, genieSeat }
    if (id === s.genieId) data.board = boardFrame(board.state)
    s.send(id, data, reliable ? 'reliable' : 'fast')
  }
  function update() {
    if (stopped || paused) return
    const time = s.now() / 1000
    while (elapsed + STEP <= time) {
      elapsed += STEP
      arena.step(STEP)
      if (arena.view.winner && !board.state.closed) board.close()
      board.advance()
      if (arena.view.winner && !board.state.balls.length) {
        s.finish({ winner: arena.view.winner, prizes: board.prizes })
        return
      }
    }
    display.draw(arena.view, elapsed, genieSeat)
    if (elapsed - lastSent >= 1 / 24) {
      for (const p of s.players) send(p.id, lastSent === -Infinity)
      lastSent = elapsed
    }
    frame = requestAnimationFrame(update)
  }
  update()
  return {
    input(id, data) {
      if (stopped || paused || arena.view.winner || !record(data) || data.epoch !== epoch) return
      const { kind, x, y, seq } = data
      if (
        !coordinate(x) ||
        typeof seq !== 'number' ||
        !Number.isSafeInteger(seq) ||
        seq <= (received.get(id) ?? 0)
      )
        return
      received.set(id, seq)
      if (id === s.genieId) {
        if (kind === 'drop') board.drop(x)
        if (kind === 'target' && coordinate(y)) board.spend(() => arena.target({ x, y }))
      } else if (kind === 'steer' && coordinate(y)) arena.steer(id, { x, y })
    },
    paused(value) {
      if (paused === value || stopped) return
      paused = value
      if (value) {
        cancelAnimationFrame(frame)
        epoch++
        received.clear()
        arena.clear()
      } else {
        lastSent = -Infinity
        update()
      }
    },
    reconnect(id) {
      send(id, true)
    },
    stop() {
      stopped = true
      cancelAnimationFrame(frame)
      display.stop()
      canvas.remove()
    },
  }
}
