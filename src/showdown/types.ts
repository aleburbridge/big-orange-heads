import type { Round } from '../types'
// The opening showdown has no outgoing Genie. An empty genieId lets every seat compete.
export type Showdown = Pick<
  Round,
  'screen' | 'silent' | 'players' | 'genieId' | 'random' | 'now' | 'send' | 'options'
> & { finish: (result: { winner: string }) => void }
export const attackSeconds = 8
