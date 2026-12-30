import type { GameState } from './gameState'
import type { Side, Game } from './types'
import { check, checkIds, count, time } from './checkpoint'
import { validateShop } from './wishes/copyShop'

const winsRequired = 3
type Score = Pick<GameState, 'genieWins' | 'humanWins'>
export function setWinner({ genieWins, humanWins }: Score): Side | undefined {
  if (genieWins >= winsRequired) return 'genie'
  if (humanWins >= winsRequired) return 'humans'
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
export function canReceiveRelic(player: { relicIds: string[] }, options: GameState['options']) {
  return player.relicIds.length < Object.keys(options.relics).length
}

// The same rules govern live transitions and the intermissions they can produce.
export function validateProgression(state: GameState, games: Record<string, Game>) {
  const { players, genie, options, winner, phase, ready } = state
  const ids = players.map((p) => p.id)
  if ((phase as string) === 'playing') throw Error('A running minigame cannot be restored')
  check(
    ['spin', 'ready', 'wish', 'partner', 'reveal', 'vote', 'relic', 'handoff', 'victory'].includes(phase),
    'unknown phase',
  )
  check(Object.hasOwn(games, state.game), 'unknown minigame')
  check(
    players.some((p) => p.id === genie && !p.hasOrangeHead) &&
      (!state.previousGenie || ids.includes(state.previousGenie)),
    'Genie identity',
  )
  check(
    time(state.elapsed) &&
      time(state.until) &&
      (phase === 'ready' || phase === 'victory') === (state.until === 0),
    'phase deadline',
  )
  check(
    count(state.number) &&
      state.number > 0 &&
      count(state.set) &&
      state.set > 0 &&
      [state.genieWins, state.humanWins].every((n) => count(n) && n <= winsRequired) &&
      Math.min(state.genieWins, state.humanWins) < winsRequired,
    'round and set score',
  )
  const validSide = (side: unknown) => side === 'genie' || side === 'humans'
  check(
    winner === undefined ? ['spin', 'ready', 'victory'].includes(phase) : validSide(winner),
    'round winner',
  )

  const completed = setWinner(state)
  if (completed)
    check(
      (phase === 'relic' || phase === 'handoff' || phase === 'victory') && winner === completed,
      'completed set score',
    )
  else check(phase !== 'relic' && phase !== 'handoff', 'unfinished set score')
  check(isVictory(players, genie) === (phase === 'victory'), 'victory condition')
  check(phase === 'ready' || ready.length === 0, 'ready seats outside Ready')
  const winners = ids.filter((id) => sideOf(id, genie) === winner)
  const losers = ids.filter((id) => sideOf(id, genie) === losingSide(winner))
  if (state.modifier) {
    const { id, side } = state.modifier
    check(validSide(side) && games[state.game].modifierOptions?.(side).some((m) => m.id === id), 'modifier')
  }
  if (phase === 'ready') {
    check(ready.length < ids.length, 'all seats already ready')
    validateShop(state.shop, ids, ready, options.balance.wishCopiesPerRound)
  }
  if (phase === 'wish') {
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
  if (phase === 'vote') {
    const available = games[state.game].modifierOptions?.(losingSide(winner)) ?? []
    check(state.ballots.length, 'empty ballot')
    checkIds(
      'ballots',
      state.ballots.map((b) => b.id),
      available.map((b) => b.id),
      true,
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
