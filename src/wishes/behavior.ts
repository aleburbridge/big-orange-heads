import type { Emit, On, Player } from '../types'

export type WishProgress = Record<string, unknown>
export type Wish<S extends WishProgress = WishProgress> = (
  owner: Player,
  on: On,
  emit: Emit,
  copies: () => number,
  progress: S,
  partner: () => string | undefined,
) => void
export type Behavior = {
  initial: () => WishProgress
  valid: (progress: WishProgress) => boolean
  activate: Wish
  requiresPartner?: boolean
}

// The catalog can store unlike wishes together. Each one owns the shape of its saved progress.
export function stateful<S extends WishProgress>(
  initial: () => S,
  valid: (state: S) => boolean,
  activate: Wish<S>,
): Behavior {
  return {
    initial,
    valid: (state) => valid(state as S),
    activate: (owner, on, emit, copies, state, partner) =>
      activate(owner, on, emit, copies, state as S, partner),
  }
}
