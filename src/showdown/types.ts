import type { Round } from '../types'
export type Showdown = Pick<
  Round,
  'screen' | 'players' | 'genieId' | 'random' | 'now' | 'send' | 'options'
> & { finish: (result: { winner: string }) => void }
export const attackSeconds = 8
