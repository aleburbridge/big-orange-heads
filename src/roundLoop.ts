import type { Delivery, Game, Round } from './types'

type RoundHandlers = Required<ReturnType<Game['start']>>

// A frame returns a winner only when the game is ready to settle. Keep the
// final scene mounted until Session calls stop after the result banner.
export function runRound<Winner extends string>(
  game: RoundHandlers & {
    frame(): Winner | undefined
    finish(winner: Winner): void
    /** Paint synchronously on start and resume. */
    immediate?: boolean
    /** Keep handling pause and reconnect while the result banner is visible. */
    syncAfterFinish?: boolean
  },
): RoundHandlers {
  let paused = false,
    finished = false,
    stopped = false
  let request: number | undefined
  function cancel() {
    if (request !== undefined) cancelAnimationFrame(request)
    request = undefined
  }
  function update() {
    if (stopped || paused || finished) return
    request = undefined
    const winner = game.frame()
    if (stopped || finished) return
    if (winner !== undefined) {
      // finish may synchronously pause the scene or dispose the round.
      finished = true
      game.finish(winner)
    } else if (!paused && request === undefined) {
      request = requestAnimationFrame(update)
    }
  }
  function resume() {
    if (finished || stopped || paused || request !== undefined) return
    if (game.immediate) update()
    else request = requestAnimationFrame(update)
  }
  resume()
  return {
    input(id, data) {
      if (!stopped && !paused && !finished) game.input(id, data)
    },
    reconnect(id) {
      if (!stopped && (!finished || game.syncAfterFinish)) game.reconnect(id)
    },
    paused(value) {
      if (stopped || (finished && !game.syncAfterFinish) || paused === value) return
      paused = value
      cancel()
      game.paused(value)
      if (!value) resume()
    },
    stop() {
      if (stopped) return
      stopped = true
      cancel()
      game.stop()
    },
  }
}

// Use the same clock for input and paint. Some showdowns freeze the winning
// tick and keep a separate counter for the remainder of the ending animation.
export function fixedSteps(
  round: Pick<Round, 'now'>,
  hz: number,
  state: { tick: number; winner?: string | null; ending?: number },
  step: () => void,
  endTicks = 0,
) {
  return () => {
    const until = Math.floor((round.now() * hz) / 1000)
    if (state.ending === undefined) {
      while (state.tick < until && !state.winner) step()
    } else {
      while (state.tick + state.ending < until && state.ending < endTicks) step()
    }
  }
}

// Publish at most once per paint, reliably on the first send across a second.
export function periodicDelivery(
  tick: number,
  last: number,
  hz: number,
  every: number,
): Delivery | undefined {
  if (tick - last < every) return
  return Math.floor(tick / hz) === Math.floor(last / hz) ? 'fast' : 'reliable'
}

export function reconnectSeat<S extends { id: string }>(
  seats: readonly S[],
  reset: (seat: S) => void,
  send: (seat: S) => void,
) {
  return (id: string) => {
    const seat = seats.find((p) => p.id === id)
    if (!seat) return
    reset(seat)
    send(seat)
  }
}
