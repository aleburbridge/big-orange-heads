import type { Round, Stat } from '../types'

export type Prize = { stat: Stat; amount: number }
export type ShowdownResult = { winner: string; prizes: readonly Prize[] }
export type Showdown = Pick<Round, 'screen' | 'players' | 'genieId' | 'random' | 'now' | 'send'> & {
  humanity: number
  finish: (result: ShowdownResult) => void
}
