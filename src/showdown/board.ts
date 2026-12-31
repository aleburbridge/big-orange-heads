import { launch, layout, step } from './pinball'
import type { Random } from '../types'
import type { Prize } from './types'

export const pockets: (Prize | 'token')[] = [
  { stat: 'gold', amount: 25 },
  { stat: 'strength', amount: 1 },
  'token',
  { stat: 'love', amount: 10 },
  { stat: 'iq', amount: 1 },
  'token',
  { stat: 'luck', amount: 1 },
  { stat: 'respect', amount: 10 },
  'token',
  { stat: 'piousness', amount: 100 },
  { stat: 'gold', amount: 25 },
]
export const field = layout(pockets.length)
export const allowance = (humanity: number) => 10 + 3 * humanity
export function createBoard(humanity: number, random: Random) {
  const prizes: Prize[] = []
  const state = {
    remaining: allowance(humanity),
    tokens: 0,
    balls: [] as ReturnType<typeof launch>[],
    last: '',
    closed: false,
  }
  function drop(x: number) {
    if (state.closed || !state.remaining || !Number.isFinite(x) || x < 0 || x > 1) return false
    state.remaining--
    state.balls.push(launch(x, random(), random()))
    return true
  }
  function spend(accept: () => boolean) {
    if (!state.closed && state.tokens && accept()) state.tokens--
  }
  function close() {
    state.closed = true
    state.tokens = state.remaining = 0
  }
  function advance() {
    state.balls = state.balls.filter((ball) => {
      const index = step(ball, field)
      if (index === undefined) return true
      const pocket = pockets[index]
      if (pocket === 'token') {
        if (!state.closed) {
          state.tokens++
          state.last = '+1 Terrorize token'
        }
      } else {
        prizes.push(pocket)
        state.last = '+' + pocket.amount + ' ' + (pocket.stat === 'iq' ? 'IQ' : pocket.stat)
      }
      return false
    })
  }
  return { state, prizes, drop, advance, close, spend }
}
export function boardFrame({ balls, ...counts }: ReturnType<typeof createBoard>['state']) {
  return { ...counts, balls: balls.map(({ x, y }) => ({ x, y })) }
}
export type BoardView = ReturnType<typeof boardFrame>
