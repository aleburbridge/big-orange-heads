import type { Progression } from './progression'
import type { MatchClock } from './matchClock'
import { roundRoster } from './roundEffects'
import type { Options, RoundPlayer } from './types'
import type { Player } from './types'
import { isShowdown, type Snapshot } from './messages'
import { displayWish } from './wishes'

// A transport can retain this packet indefinitely. No live objects or other seats' choices escape.
export function controllerView(
  match: Progression,
  player: Player,
  session: string,
  clock: MatchClock,
  cue?: Snapshot['cue'],
): Snapshot {
  return structuredClone<Snapshot>({
    type: 'state',
    cue,
    ball:
      isShowdown(match.phase) && player.id !== match.genie ? match.players.indexOf(player) + 1 : undefined,
    session,
    // Keep the existing vote controls private to the losing seats.
    phase:
      match.phase === 'wish' && match.prompts.has(player.id) && match.losers.some((p) => p.id === player.id)
        ? 'vote'
        : match.phase,
    roundId: match.roundId,
    number: match.number,
    game: match.phase === 'spin' ? '' : match.game,
    modifier: match.modifier,
    genie: match.genie,
    genieName: match.leader.name,
    genieMask: match.leader.mask,
    genieousness: match.genieousness,
    humanity: match.humanity,
    winner: match.winner,
    iqChange: match.iqChange(player.id),
    player: player.checkpoint(),
    wishes: [...new Set(player.wishIds)].map((id) => ({
      id,
      ...displayWish(match.wishes.describe(id, player.id), player.hasOrangeHead),
    })),
    prompt: match.prompts.get(player.id),
    bonus: match.bonus.view(player),
    now: clock.now(),
    until: match.until,
    roundStart: match.roundStart,
    paused: clock.paused,
    ready: match.ready.has(player.id),
  })
}

// The shared display sees who locked in or has a popup, never the draft, offer or hidden cards.
export type MatchView = Readonly<{
  cue?: Snapshot['cue']
  id: string
  phase: Snapshot['phase']
  roundId: string
  game: string
  readyCue?: string
  number: number
  set: number
  genie: string
  genieName: string
  genieMask?: Snapshot['genieMask']
  humanity: number
  genieousness: number
  previousGenie: string
  target: number
  genieWins: number
  humanWins: number
  winner: Snapshot['winner']
  losingSide: Progression['losingSide']
  modifier: Readonly<Snapshot['modifier']>
  summary: string
  reveal: readonly { readonly name: string; readonly cards: readonly string[] }[]
  players: readonly RoundPlayer[]
  popupOwner?: string
  ready: ReadonlySet<string>
  locks: ReadonlyMap<string, boolean>
  waiting: readonly { readonly id: string; readonly name: string }[]
  paused: boolean
  until: number
  wheel: Options['wheel']
  now: () => number
}>

export function matchView(
  m: Progression,
  id: string,
  clock: MatchClock,
  waiting: readonly Player[],
  cue?: Snapshot['cue'],
): MatchView {
  return {
    cue: cue && { ...cue },
    id,
    phase: m.phase,
    roundId: m.roundId,
    game: m.game,
    readyCue:
      m.phase === 'ready' || (m.phase === 'playing' && cue?.kind === 'enter')
        ? m.currentGame.readyCue?.(m.options)
        : undefined,
    number: m.number,
    set: m.set,
    genie: m.genie,
    genieName: m.leader.name,
    genieMask: m.leader.mask,
    humanity: m.humanity,
    genieousness: m.genieousness,
    previousGenie: m.previousGenie,
    target: m.target,
    genieWins: m.genieWins,
    humanWins: m.humanWins,
    winner: m.winner,
    losingSide: m.losingSide,
    modifier: m.modifier && { ...m.modifier },
    summary: m.summary,
    reveal: structuredClone(m.reveal),
    players: roundRoster(m.players, m.genie),
    popupOwner: m.bonus.popupOwner(),
    ready: new Set(m.ready),
    locks: new Map(Array.from(m.prompts, ([id, prompt]) => [id, prompt.locked])),
    waiting: waiting.map(({ id, name }) => ({ id, name })),
    paused: clock.paused,
    until: m.until,
    wheel: structuredClone(m.options.wheel),
    now: clock.now,
  }
}
