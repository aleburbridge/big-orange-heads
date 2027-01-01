// Local audio only. Events never enter player snapshots or the match clock.
export type Cue =
  | 'jump'
  | 'pickup'
  | 'kick'
  | 'throw'
  | 'dash'
  | 'hit'
  | 'death'
  | 'bomb'
  | 'score'
  | 'bounce'
  | 'land'
  | 'respawn'
  | 'flap'
  | 'glance'

export type Emit = (cue: Cue) => void
