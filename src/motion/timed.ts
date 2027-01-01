import type { Round, RoundPlayer, Side } from '../types'
import { record } from '../messages'
import { frame, numeric, scoreboard, letter } from './shared'
import { penalty } from '../roundEffects'
import { spillMusic } from './spillMusic'

export function timed(
  r: Round,
  kind: 'punch' | 'spill',
  heading: string | ((scores: number[], genieIndex: number) => string),
  setup: (p: RoundPlayer) => object,
  display: (scene: HTMLElement) => (score: number, angle: number) => void,
  decide: (scores: number[], genieIndex: number) => { winner: Side; summary: string },
) {
  const cfg = r.options.minigames[kind === 'punch' ? 'punching' : 'dontSpill']
  const board = scoreboard(r, kind, typeof heading === 'string' ? heading : '')
  const music = kind === 'spill' ? spillMusic(r.screen) : undefined
  const lanes = board.columns.map(({ p, number, scene }) => ({
    p,
    number,
    draw: display(scene),
    score: kind === 'punch' ? 0 : 100,
    angle: 0,
    done: false,
    reported: false,
    settings: setup(p),
  }))
  let paused = false,
    ended = false
  const genieIndex = lanes.findIndex((l) => l.p.id === r.genieId)
  const scores = () => lanes.map((l) => l.score)
  function refresh(lane: (typeof lanes)[number]) {
    // Only this phone supplied a new sample. Redrawing another glass with
    // its previous amount would stop its spill animation between readings.
    letter(
      lane.number,
      kind === 'punch' ? (lane.score === 1 ? '1 hit' : lane.score + ' hits') : lane.score.toFixed(1) + '%',
    )
    lane.draw(lane.score, lane.angle)
  }
  function refreshHeading() {
    if (typeof heading === 'function') letter(board.objective, heading(scores(), genieIndex))
  }
  function reconnect(id: string) {
    const lane = lanes.find((l) => l.p.id === id)
    if (lane) r.send(id, { type: 'begin', ...lane.settings, score: lane.score, final: lane.done })
  }
  function finish() {
    if (ended || paused || !lanes.every((l) => l.done)) return
    ended = true
    music?.pause()
    const result = decide(scores(), genieIndex)
    r.result?.(result.summary)
    r.finish(result.winner, penalty(r, cfg))
  }
  function expire() {
    // Preserve the last accepted cumulative value if a phone stops streaming
    // without disconnecting. A silent glass has never reported a full score.
    if (r.now() < cfg.durationSeconds * 1000 + 2000) return false
    for (const lane of lanes) {
      if (!lane.reported) lane.score = 0
      lane.done = true
    }
    finish()
    return true
  }
  refreshHeading()
  lanes.forEach(refresh)
  lanes.forEach((l) => reconnect(l.p.id))
  const cancel = frame(() => {
    if (paused || ended) return
    const elapsed = r.now() / 1000
    const remaining = cfg.durationSeconds - elapsed
    board.update(remaining, cfg.durationSeconds)
    if (elapsed > 0) music?.update(remaining)
    expire()
  })
  return {
    input(id: string, m: unknown) {
      if (paused || ended || !record(m) || !numeric(m.score) || m.score < 0 || typeof m.final !== 'boolean')
        return
      const lane = lanes.find((l) => l.p.id === id)
      if (!lane || lane.done || expire()) return
      if (kind === 'punch' ? !Number.isSafeInteger(m.score) : m.score > 100) return
      // A final from a resumed phone supersedes any in-flight fast packets.
      if (!m.final && (kind === 'punch' ? m.score < lane.score : m.score > lane.score)) return
      if (kind === 'spill' && numeric(m.angle)) lane.angle = m.angle
      lane.reported = true
      lane.score = m.score
      lane.done = m.final
      refresh(lane)
      refreshHeading()
      finish()
    },
    reconnect,
    paused(v: boolean) {
      paused = v
      if (v) music?.pause()
    },
    stop() {
      ended = true
      cancel()
      music?.stop()
      board.remove()
    },
  }
}
