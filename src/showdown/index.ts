import { axis, countdownSeconds, freshInput } from '../messages'
import type { Game } from '../types'
import { arenaFrame, createArena, hz, type ArenaView } from './arena'
import { arenaDisplay } from './view'
import { showdownTitles } from './titles'
import { attackSeconds, type Showdown } from './types'

export { showdownController, showdownReady } from './phone'
export { prepareShowdown } from './view'
export type Frame = { arena: ArenaView; cooldown?: number; time: number; epoch: number; genieSeat: number }
export function startShowdown(s: Showdown, intro = () => 0): ReturnType<Game['start']> {
  const arena = createArena(s.players, s.genieId, s.random)
  let next = attackSeconds * hz
  const canvas = s.screen.ownerDocument.createElement('canvas')
  canvas.className = 'showdown-arena'
  canvas.width = canvas.height = 1100
  canvas.setAttribute('aria-label', showdownTitles.bumperBalls + ' · last ball standing')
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
  const displayTime = () => (tick ? tick / hz : intro())
  function send(id: string, reliable = false, snapshot = arenaFrame(arena.view), time = displayTime()) {
    const data: Frame = { arena: snapshot, time, epoch, genieSeat }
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
    const time = displayTime()
    display.draw(arena.view, time, genieSeat)
    const { winner } = arena.view
    const frameTick = tick || Math.floor(time * hz)
    const beat = frameTick >= -countdownSeconds * hz && frameTick !== lastSent && lastSent < 0
    if (winner || beat || frameTick - lastSent >= hz / 24) {
      const snapshot = arenaFrame(arena.view)
      const reliable = !!winner || beat || lastSent === -Infinity
      for (const p of s.players) send(p.id, reliable, snapshot, time)
      lastSent = frameTick
    }
    if (winner) s.finish({ winner })
    else frame = requestAnimationFrame(update)
  }
  update()
  return {
    input(id, data) {
      if (stopped || paused || arena.view.winner || !freshInput(data, epoch, received.get(id) ?? 0)) return
      const { kind, x, y, seq } = data
      const genie = s.genieId && id === s.genieId
      if (kind !== (genie ? 'target' : 'steer') || !axis(x) || !axis(y)) return
      received.set(id, seq)
      if (genie) {
        if (tick >= next && arena.target({ x, y })) next = tick + attackSeconds * hz
      } else arena.steer(id, { x, y })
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
