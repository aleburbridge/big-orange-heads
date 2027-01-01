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
  return {
    cue: cue && { ...cue },
    phase: m.phase,
    roundId: m.roundId,
    number,
    game,
    genie,
    hearts,
    winner,
    genieName: m.leader.name,
    incomingFace: m.phase === 'handoff' ? m.leader.face : undefined,
    genieMask: m.leader.mask,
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
  const wishes = player.wishIds.length ? catalogFor(m.currentGame, player, m.genie) : []
  return structuredClone<Snapshot>({
    ...shared(m, cue),
    type: 'state',
    session,
    ball:
      isShowdown(m.phase) && m.state.game === 'bumperBalls' && player.id !== m.genie
        ? m.players.indexOf(player) + 1
        : undefined,
    iqChange: m.iqChange(player.id),
    player: { ...player, face: visibleFace(player) },
    wishes: wishes
      .filter((w) => player.wishIds.includes(w.id))
      .map((w) => ({ id: w.id, ...(player.hasOrangeHead ? displayWish(w, 1, Math.random) : w) })),
    prompt: m.offers.find((o) => o.playerId === player.id)?.prompt,
    now: clock.now(),
    roundStart: m.roundStart,
    paused: clock.paused,
    ready: m.ready.has(player.id),
  })
}

export type IqRecap = {
  maximum: number
  humans: (Pick<PlayerState, 'id' | 'name' | 'face'> & { before: number; after: number })[]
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
) {
  return {
    ...shared(m, cue),
    id,
    victoryPose,
    reign: m.state.reign,
    newHeads,
    heartLoss: recap === 'heart',
    iqRecap: recap === 'heart' ? undefined : recap,
    readyCue: m.phase === 'ready' ? m.currentGame.readyCue?.(m.options) : undefined,
    summary: m.summary,
    reveal: structuredClone(m.reveal),
    players: roundRoster(m.players, m.genie).map(({ wishIds, ...p }) => p),
    ready: new Set(m.ready),
    locks: new Map(m.offers.map(({ playerId, prompt }) => [playerId, prompt.locked])),
    waiting: waiting.map(({ id, name }) => ({ id, name })),
    paused: clock.paused,
    now: clock.now,
  }
}
