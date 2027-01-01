import { record } from '../messages'
import type { Game } from '../types'
import { arenaFrame, createArena, type ArenaView } from './arena'
import { arenaDisplay } from './view'
import { showdownTitle } from './phone'
import { attackSeconds, type Showdown } from './types'
const hz = 240

export { showdownTitle, showdownController, showdownReady } from './phone'
export { prepareShowdown } from './view'
export type Frame = { arena: ArenaView; cooldown?: number; time: number; epoch: number; genieSeat: number }
const coordinate = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1
export function startShowdown(s: Showdown): ReturnType<Game['start']> {
  const arena = createArena(s.players, s.genieId, s.random)
  let next = attackSeconds * hz
  const canvas = s.screen.ownerDocument.createElement('canvas')
  canvas.className = 'showdown-arena'
  canvas.width = canvas.height = 1100
  canvas.setAttribute('aria-label', showdownTitle + ' · last ball standing')
  s.screen.append(canvas)
  const display = arenaDisplay(canvas.getContext('2d')!)
  const genieSeat = 1 + s.players.findIndex((p) => p.id === s.genieId)
  let paused = false,
    stopped = false,
    tick = 0,
    frame = 0,
    lastSent = -Infinity,
    epoch = 0
  // Sequence numbers order fast steering against reliable releases. A pause invalidates old packets.
  const received = new Map<string, number>()
  function send(id: string, reliable = false, snapshot = arenaFrame(arena.view)) {
    const data: Frame = { arena: snapshot, time: tick / hz, epoch, genieSeat }
    if (s.genieId && id === s.genieId) data.cooldown = Math.max(0, (next - tick) / hz)
    s.send(id, data, reliable ? 'reliable' : 'fast')
  }
  function update() {
    if (stopped || paused || arena.view.winner) return
    const until = Math.floor((s.now() * hz) / 1000)
    while (tick < until && !arena.view.winner) {
      tick++
      arena.step(1 / hz)
    }
    display.draw(arena.view, tick / hz, genieSeat)
    // The last snapshot starts the eliminated rider's fall on both displays.
    const { winner } = arena.view
    if (winner || tick - lastSent >= hz / 24) {
      const snapshot = arenaFrame(arena.view)
      for (const p of s.players) send(p.id, !!winner || lastSent === -Infinity, snapshot)
      lastSent = tick
    }
    if (winner) s.finish({ winner })
    else frame = requestAnimationFrame(update)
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
      if (s.genieId && id === s.genieId) {
        if (kind === 'target' && tick >= next && coordinate(y) && arena.target({ x, y }))
          next = tick + attackSeconds * hz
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
