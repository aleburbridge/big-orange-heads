import defaults from '../../spec/big-orange-heads-options.json'
import type { Mask } from '../genie/selection'
import { countdownSeconds, flightMs } from '../messages'
import { seatSession } from './seats'
import { example, exampleCount, exampleOffset } from './examples'

export { exampleCount }
export const previewMs = 7000

function startExample(
  screen: HTMLElement,
  game: string,
  twist: string | undefined,
  mask: Mask | undefined,
  index: number,
  opening: boolean,
) {
  const state = example(defaults, game, twist, index)
  if (opening) {
    Object.assign(state, { genie: '', reign: 0, number: 1, winner: undefined })
    for (const player of state.players) player.genieousness = 0
  }
  state.players = state.players.map((p) => (p.id === state.genie ? { ...p, mask } : p))

  // The host's next draw must not depend on how long everyone spends at Ready.
  let seed = 453 + index
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  let offset = 0
  const { session, ids, play } = seatSession(screen, state, {
    example: index,
    random,
    clock: () => Math.floor(performance.now()) + offset,
  })
  const { roundId } = session.view()
  function ready() {
    for (const id of ids) session.input(id, { type: 'ready', roundId })
  }
  try {
    session.start()
    ready()
    // Seek past the introduction on this clock alone. Holding the result cue keeps
    // the last frame on the screen even when the bots win in under seven seconds.
    offset += flightMs
    session.tick()
    const intro = session.view().cue
    if (intro?.kind === 'intro') {
      offset += intro.durationMs
      session.tick()
    }
    if (session.view().cue?.kind === 'countdown') {
      offset += countdownSeconds * 1000
      session.tick()
    }
    play()
    offset += exampleOffset(game, index)
  } catch (error) {
    session.dispose()
    throw error
  }

  return {
    play,
    paused(value: boolean) {
      session.connections(value ? new Set() : ids)
      if (!value) ready()
    },
    stop: () => session.dispose(),
  }
}

export function playPreview(
  screen: HTMLElement,
  game: string,
  twist: string | undefined,
  mask: Mask | undefined,
  changed: (index: number) => void,
  opening = false,
) {
  let index = 0
  let clip = startExample(screen, game, twist, mask, index, opening)
  changed(0)
  let remaining = previewMs
  let deadline = performance.now() + remaining
  let timer = schedule()

  // Give the bots a 20 Hz input loop and wake on the exact cut after a pause.
  function schedule() {
    return setTimeout(tick, Math.min(50, Math.ceil(deadline - performance.now())))
  }

  function tick() {
    if (performance.now() < deadline) clip.play()
    else {
      clip.stop()
      index = (index + 1) % exampleCount
      clip = startExample(screen, game, twist, mask, index, opening)
      changed(index)
      deadline = performance.now() + previewMs
    }
    timer = schedule()
  }

  let paused = false
  return {
    paused(value: boolean) {
      if (value === paused) return
      paused = value
      clip.paused(value)
      if (paused) {
        clearTimeout(timer)
        remaining = deadline - performance.now()
      } else {
        deadline = performance.now() + remaining
        timer = schedule()
      }
    },
    stop() {
      clearTimeout(timer)
      clip.stop()
    },
  }
}
