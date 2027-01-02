import { fitField } from '../fieldCanvas'
import { arenaFor } from './maps'
import { across, hz, wrap } from './physics'
import { display, scenes, width as fieldWidth, type Scene } from './render'
import type { Frame, Point } from './types'

// Smooth the short gaps between host updates. Never advance past the newest
// authoritative position or tween across a respawn, pause or long packet gap.
export function between(arena: Scene['arena'], f: Frame, from: Frame | undefined, fraction: number): Scene {
  const source =
    from && from.epoch === f.epoch && f.tick - from.tick <= hz / 8 && !f.winner && fraction < 1
      ? from
      : undefined
  function blend<T extends Point>(to: T, old?: Point): T {
    if (!old) return to
    const dx = across(to.x - old.x, arena.width)
    const dy = to.y - old.y
    if (dx * dx + dy * dy > 9) return to
    return { ...to, x: wrap(old.x + dx * fraction, arena.width), y: old.y + dy * fraction }
  }
  const players = f.players.map((p, i) => {
    const old = source?.players[i]
    const pose = blend(p, old && !old.out && !p.out ? old : undefined)
    return p.genie ? { ...pose, mask: f.genieMask } : pose
  })
  // Deposits, pickups and explosions can change the indices of surviving items.
  const berries =
    source && source.berries.length === f.berries.length
      ? f.berries.map((b, i) => blend(b, source.berries[i]))
      : f.berries
  const bombs =
    source && source.bombs.length === f.bombs.length
      ? f.bombs.map((b, i) => blend(b, source.bombs[i]))
      : f.bombs
  return {
    arena,
    players,
    berries,
    bombs,
    blasts: f.blasts,
    tick: f.tick,
    goal: f.goal,
    score: f.score,
    filled: f.filled,
    winner: f.winner,
  }
}

export function monitor(canvas: HTMLCanvasElement, first: Frame) {
  const win = canvas.ownerDocument.defaultView!
  const view = display(canvas, first.twist, first.self)
  const arena = arenaFor(first.players.length)
  const background =
    import.meta.env.BASE_URL + 'assets/sprites/geen/' + scenes[first.players.length - 3] + '.webp'
  canvas.style.setProperty('--scenery', 'url("' + background + '")')
  let latest = first
  let previous: Frame | undefined
  let received = 0,
    duration = 0,
    raf = 0
  let paused = false,
    stopped = false

  function draw(now: number) {
    if (stopped) return
    raf = 0
    const t = previous && duration > 0 ? Math.max(0, Math.min(1, (now - received) / duration)) : 1
    view.draw(between(arena, latest, previous, t))
    // At the end of interpolation the picture cannot change until a packet arrives.
    if (!paused && !latest.winner && t < 1) raf = win.requestAnimationFrame(draw)
  }
  function refresh() {
    win.cancelAnimationFrame(raf)
    draw(win.performance.now())
  }
  // CSS object-fit centres the whole arena in either orientation. Cache the projected hit boxes once
  // per resize, so fading the overlay never changes the actual touch targets.
  let overlays: { node: HTMLElement; x: number; y: number; rx: number; ry: number }[] = []
  function revealPlayer() {
    const me = latest.players[latest.self]
    for (const { node, x, y, rx, ry } of overlays) {
      const covered = !me.out && Math.abs(x - me.x) < rx && Math.abs(y - me.y) < ry
      node.classList.toggle('over-player', covered)
    }
  }
  const resize = new ResizeObserver(([entry]) => {
    if (stopped) return
    const { width, height } = entry.contentRect
    if (!width || !height) return
    fitField(canvas, fieldWidth, entry.contentRect)
    overlays.forEach(({ node }) => node.classList.remove('over-player'))
    overlays = []
    const unit = Math.min(width / arena.width, height / arena.height)
    const rect = canvas.getBoundingClientRect()
    const left = rect.left + (width - unit * arena.width) / 2
    const top = rect.top + (height - unit * arena.height) / 2
    const controls = canvas.parentElement!.querySelectorAll<HTMLElement>(
      '.geen-hint, .geen-disc, .geen-status, .geen-hud',
    )
    for (const node of controls) {
      const box = node.getBoundingClientRect()
      overlays.push({
        node,
        x: (box.left + box.width / 2 - left) / unit,
        y: (box.top + box.height / 2 - top) / unit,
        rx: box.width / 2 / unit + 0.75,
        ry: box.height / 2 / unit + 1,
      })
    }
    revealPlayer()
    refresh()
  })
  resize.observe(canvas)
  refresh()
  return {
    receive(f: Frame) {
      previous = paused ? undefined : latest
      duration = Math.min(50, ((f.tick - latest.tick) * 1000) / hz)
      received = win.performance.now()
      latest = f
      revealPlayer()
      if (paused || f.winner) refresh()
      else if (!raf) raf = win.requestAnimationFrame(draw)
    },
    paused(value: boolean) {
      paused = value
      previous = undefined
      refresh()
    },
    stop() {
      stopped = true
      resize.disconnect()
      win.cancelAnimationFrame(raf)
      view.stop()
    },
  }
}
