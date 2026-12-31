import { isReady, isLive } from './messages'
import type { GameState } from './gameState'
import type { Side, Game } from './types'
import { check, checkIds, count, time } from './checkpoint'

export const showdownThreshold = 100
export const winsRequired = (game: Game) => Math.ceil((game.bestOf ?? 3) / 2)
type Score = Pick<GameState, 'genieWins' | 'humanWins'>
export function setWinner({ genieWins, humanWins }: Score, game: Game): Side | undefined {
  if (genieWins >= winsRequired(game)) return 'genie'
  if (humanWins >= winsRequired(game)) return 'humans'
}
export function isVictory(players: readonly { id: string; hasOrangeHead: boolean }[], genie: string) {
  return players.every((p) => p.id === genie || p.hasOrangeHead)
}
export function sideOf(id: string, genie: string): Side {
  return id === genie ? 'genie' : 'humans'
}
export function losingSide(winner?: Side): Side {
  return winner === 'humans' ? 'genie' : 'humans'
}
export function resolveModifier(game: Game, modifier: GameState['modifier']) {
  if (!modifier) return
  const { id, side } = modifier
  check(side === 'genie' || side === 'humans', 'modifier side')
  const option = game.modifierOptions?.(side).find((m) => m.id === id)
  check(option, 'modifier')
  return { id, side, label: option.label }
}
export function canReceiveRelic(player: { relicIds: string[] }, options: GameState['options']) {
  return player.relicIds.length < Object.keys(options.relics).length
}

// The same rules govern live transitions and the intermissions they can produce.
export function validateProgression(state: GameState, games: Record<string, Game>) {
  const { players, genie, options, winner, phase, ready } = state
  const ids = players.map((p) => p.id)
  if (isLive(phase)) throw Error('A running minigame cannot be restored')
  check(
    [
      'showdownReady',
      'spin',
      'ready',
      'wish',
      'partner',
      'reveal',
      'vote',
      'relic',
      'handoff',
      'victory',
    ].includes(phase),
    'unknown phase',
  )
  check(Object.hasOwn(games, state.game), 'unknown minigame')
  const needed = winsRequired(games[state.game])
  check(
    players.some((p) => p.id === genie && !p.hasOrangeHead),
    'Genie identity',
  )
  check(
    time(state.elapsed) &&
      time(state.until) &&
      (isReady(phase) || phase === 'victory') === (state.until === 0),
    'phase deadline',
  )
  check(
    count(state.number) &&
      state.number > 0 &&
      count(state.set) &&
      state.set > 0 &&
      [state.genieWins, state.humanWins].every((n) => count(n) && n <= needed) &&
      Math.min(state.genieWins, state.humanWins) < needed,
    'round and set score',
  )
  const validSide = (side: unknown) => side === 'genie' || side === 'humans'
  check(
    winner === undefined ? ['spin', 'ready', 'victory'].includes(phase) : validSide(winner),
    'round winner',
  )

  check(count(state.genieousness) && count(state.humanity), 'progress meters')
  if (phase === 'showdownReady') check(state.genieousness >= showdownThreshold, 'showdown threshold')
  if (phase === 'handoff')
    check(ids.includes(state.previousGenie) && state.previousGenie !== genie, 'handoff')
  const completed = setWinner(state, games[state.game])
  if (completed)
    check(
      (phase === 'showdownReady' || phase === 'relic' || phase === 'handoff' || phase === 'victory') &&
        winner === completed,
      'completed set score',
    )
  else check(phase !== 'showdownReady' && phase !== 'relic' && phase !== 'handoff', 'unfinished set score')
  check(isVictory(players, genie) === (phase === 'victory'), 'victory condition')
  check(isReady(phase) || ready.length === 0, 'ready seats outside Ready')
  const winners = ids.filter((id) => sideOf(id, genie) === winner)
  const losers = ids.filter((id) => sideOf(id, genie) === losingSide(winner))
  const played = state.genieWins + state.humanWins
  if (phase === 'spin') check(!played && !winner, 'spin during a set')
  if (phase === 'vote') check(played && !completed, 'vote outside rematch')
  // Unlike wish and reveal, the last round has already been scored here.
  if ((phase === 'ready' || phase === 'vote') && winner)
    check((winner === 'genie' ? state.genieWins : state.humanWins) > 0, 'winner missing from score')
  if (phase === 'relic') check(needed > 1, 'one-off relic')
  if (state.modifier) {
    check(played && (phase === 'ready' || phase === 'victory'), 'modifier outside rematch')
    check(!winner || state.modifier.side === losingSide(winner), 'modifier must help the losing side')
    resolveModifier(games[state.game], state.modifier)
  }
  if (isReady(phase)) check(ready.length < ids.length, 'all seats already ready')
  if (phase === 'wish') {
    check(typeof state.summary === 'string', 'round summary')
    checkIds(
      'IQ changes',
      state.iqChanges.map(([id]) => id),
      ids,
      true,
    )
    check(
      state.iqChanges.every(([, delta]) => Number.isFinite(delta)),
      'IQ change',
    )
  }
  if (phase === 'reveal' || phase === 'partner') {
    const recipients = players.filter((p) => winners.includes(p.id))
    check(
      Array.isArray(state.reveal) &&
        state.reveal.length === recipients.length &&
        state.reveal.every(
          (row, i) =>
            row.name === recipients[i].name &&
            Array.isArray(row.cards) &&
            row.cards.length >= 1 &&
            row.cards.length <= 2 &&
            row.cards.every((name) => typeof name === 'string' && name.length > 0),
        ),
      'wish reveal',
    )
  }
  if (phase === 'vote') {
    const available = games[state.game].modifierOptions?.(losingSide(winner)) ?? []
    check(state.ballots.length, 'empty ballot')
    checkIds(
      'ballots',
      state.ballots.map((b) => b.id),
      available.map((b) => b.id),
      true,
    )
    check(
      state.ballots.every((b) => available.some((m) => m.id === b.id && m.label === b.label)),
      'ballot labels',
    )
  }
  if (phase === 'relic') {
    const eligible = players.filter((p) => winners.includes(p.id) && canReceiveRelic(p, options))
    checkIds(
      'relic recipients',
      state.rewards.map(([id]) => id),
      eligible.map((p) => p.id),
      true,
    )
    for (const [id, items] of state.rewards) {
      const owner = players.find((p) => p.id === id)!
      check(items.length && items.length <= options.choices.relicOfferSize, 'relic offer size')
      checkIds(
        'relic offer',
        items.map((item) => item.id),
        Object.keys(options.relics).filter((key) => !owner.relicIds.includes(key)),
      )
    }
  }
  if (phase === 'wish' || phase === 'vote' || phase === 'relic' || phase === 'partner') {
    const expected =
      phase === 'wish' || phase === 'partner'
        ? winners
        : phase === 'vote'
          ? losers
          : state.rewards.map(([id]) => id)
    checkIds(
      'pending choices',
      state.choices.map(([id]) => id),
      expected,
      phase !== 'partner',
    )
    check(
      state.choices.some(([, choice]) => !choice.locked) &&
        state.choices.every(([, choice]) => typeof choice.locked === 'boolean'),
      'choice locks',
    )
  }
  return phase === 'wish' ? winners : []
}
