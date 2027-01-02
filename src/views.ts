import { showdowns } from './showdown/catalog'
import type { GenieProgress, IqRecap } from './iqRecap'
import { visibleFace } from './human'
import type { Progression } from './progression'
import type { MatchClock } from './matchClock'
import type { PlayerState, RoundPlayer } from './types'
import { isShowdown, type Snapshot } from './messages'
import { catalogFor, displayWish } from './wishes'

export function roundRoster(players: readonly PlayerState[], genie: string): RoundPlayer[] {
  return players.map((p) => ({
    ...p,
    face: visibleFace(p),
    mask: p.id === genie ? p.mask : undefined,
    wishIds: [...p.wishIds],
  }))
}
function shared(m: Progression, cue?: Snapshot['cue']) {
  const { game, genie, hearts, winner, number, twist } = m.state
  const leader = m.leader
  return {
    cue: cue && { ...cue },
    phase: m.phase,
    roundId: m.roundId,
    number,
    game,
    genie,
    hearts,
    winner,
    genieName: leader?.name ?? '',
    genieTotal: leader?.genieousness ?? 0,
    incomingFace: m.phase === 'handoff' ? leader?.face : undefined,
    genieMask: leader?.mask,
    until: m.until,
    twist: twist ? { ...m.currentGame.twists.find((t) => t.id === twist)! } : undefined,
  }
}
export function controllerView(
  m: Progression,
  player: PlayerState,
  session: string,
  clock: MatchClock,
  cue?: Snapshot['cue'],
): Snapshot {
  const wishes = player.wishIds.length ? catalogFor(m.currentGame, player, m.genie, m.state.twist) : []
  return structuredClone<Snapshot>({
    ...shared(m, cue),
    type: 'state',
    session,
    ball:
      isShowdown(m.phase) && showdowns[m.state.game].numberedBalls && player.id !== m.genie
        ? m.players.indexOf(player) + 1
        : undefined,
    iqChange: m.iqChange(player.id),
    player: { ...player, face: visibleFace(player) },
    wishes: wishes
      .filter((w) => player.wishIds.includes(w.id))
      .map((w) => ({ id: w.id, ...displayWish(w, player.hasOrangeHead) })),
    prompt: m.offers.find((o) => o.playerId === player.id)?.prompt,
    now: clock.now(),
    roundStart: m.roundStart,
    paused: clock.paused,
    ready: m.ready.has(player.id),
  })
}

export type MatchView = ReturnType<typeof matchView>
export function matchView(
  m: Progression,
  id: string,
  clock: MatchClock,
  waiting: readonly PlayerState[],
  cue?: Snapshot['cue'],
  newHeads?: readonly Pick<PlayerState, 'id' | 'name' | 'face'>[],
  recap?: 'heart' | IqRecap,
  victoryPose = { tilt: 0, spin: 0 },
  genieProgress?: GenieProgress,
) {
  return {
    ...shared(m, cue),
    id,
    victoryPose,
    genieProgress,
    reign: m.state.reign,
    newHeads,
    heartLoss: recap === 'heart',
    iqRecap: recap === 'heart' ? undefined : recap,
    readyCue: m.phase === 'ready' ? m.currentGame.readyCue?.(m.options, m.players.length) : undefined,
    summary: m.summary,
    reveal: structuredClone(m.reveal),
    players: roundRoster(m.players, m.genie).map(({ wishIds, nakama, ...p }) => p),
    ready: new Set(m.ready),
    locks: new Map(m.offers.map(({ playerId, prompt }) => [playerId, prompt.locked])),
    waiting: waiting.map(({ id, name }) => ({ id, name })),
    paused: clock.paused,
    now: clock.now,
  }
}
