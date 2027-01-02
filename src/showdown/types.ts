import type { Game, GameInfo, Phone, Round } from '../types'
import type { RoundCue } from '../messages'

export const bumperTitle = 'Bumper Balls 64'

export type ShowdownGame = GameInfo & {
  validate: Game['validate'] | undefined
  numberedBalls?: boolean
  start(round: Showdown, intro: () => number): ReturnType<Game['start']>
  introTime?: (cue: RoundCue | undefined, elapsed: number) => number
  controller(phone: Phone, genie: boolean): ReturnType<Game['controller']>
}

// The opening showdown has no outgoing Genie. An empty genieId lets every seat compete.
export type Showdown = Pick<
  Round,
  'screen' | 'silent' | 'players' | 'genieId' | 'random' | 'now' | 'send' | 'options'
> & { finish: (result: { winner: string }) => void }
export const attackSeconds = 8
