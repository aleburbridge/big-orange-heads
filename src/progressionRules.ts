import { showdownIds } from './showdown/catalog'
import type { GameState, Position } from './gameState'
import { check, checkIds, count, time } from './checkpoint'
import type { Game } from './types'
import { genieHearts, isReady } from './messages'
import { canTake, catalogFor, eligibleWishes, isRarity } from './wishes'
import { updateDraft } from './prompts'

export function baseIqLoss({ options, reign, number }: Position) {
  return options.iq.loss + 5 * (reign - 1) + 5 * (number - 1)
}

export const sideOf = (id: string, genie: string) => (id === genie ? 'genie' : 'humans')
export function teammates(players: GameState['players'], genie: string, id: string) {
  return players.filter((p) => p.id !== genie && p.id !== id)
}
export function validateProgression(s: GameState, games: Record<string, Game>) {
  const { players, genie, phase, game, twist, hearts, ready, winner } = s
  const showdown = phase === 'showdownReady'
  const opening = s.reign === 0
  const choosing = phase === 'game' || phase === 'handoff'
  check(
    ['game', 'twist', 'ready', 'wish', 'reveal', 'victory', 'showdownReady', 'handoff'].includes(phase),
    'phase',
  )
  check('offers' in s === ['game', 'twist', 'wish'].includes(phase), 'decision')
  const timed = 'offers' in s || phase === 'reveal' || phase === 'handoff'
  check(time(s.elapsed) && time(s.until) && (timed ? s.until > 0 : s.until === 0), 'clock')
  check(count(s.number) && s.number > 0 && count(s.reign), 'round')
  if (opening)
    check(
      showdown &&
        s.number === 1 &&
        winner === undefined &&
        players.every((p) => p.iq === s.options.iq.start && !p.hasOrangeHead),
      'opening showdown',
    )
  check(count(hearts) && hearts <= genieHearts && showdown === (hearts === 0), 'hearts')
  check(!ready.length || (isReady(phase) && ready.length < players.length), 'ready phase')
  check(winner === undefined || winner === 'genie' || winner === 'humans', 'winner')
  check((phase === 'victory') === players.every((p) => p.id === genie || p.hasOrangeHead), 'victory')
  if (choosing || phase === 'twist') {
    check(
      s.number === 1 &&
        hearts === genieHearts &&
        !winner &&
        players.every((p) => p.iq === s.options.iq.start),
      'fresh reign',
    )
  }
  if (showdown) check(showdownIds.includes(game) && (opening || winner === 'humans'), 'showdown')
  else if (choosing) check(game === '', 'selection')
  else check(Object.hasOwn(games, game), 'minigame')
  check(
    showdown || choosing || phase === 'twist' ? twist === '' : games[game].twists.some((t) => t.id === twist),
    'twist',
  )
  for (const p of players) {
    const wishes = games[game] ? catalogFor(games[game], p, genie, twist) : []
    check(
      p.wishIds.every((id, i) =>
        wishes.some((w) => w.id === id && canTake(w, p.wishIds.slice(0, i), players.length - 1)),
      ),
      'owned wishes',
    )
    check(
      p.wishIds.includes('nakama')
        ? teammates(players, genie, p.id).some((t) => t.id === p.nakama)
        : p.nakama === undefined,
      'nakama',
    )
    if (choosing || phase === 'twist') check(!p.wishIds.length, 'new wishes')
  }
  if (phase === 'reveal' || phase === 'wish' || phase === 'victory') check(winner, 'missing winner')
  if (phase === 'reveal')
    check(
      s.reveal.length === players.length &&
        s.reveal.every(
          (e) =>
            e.cards.length &&
            e.cards.every(
              ({ name, rarity }) => typeof name === 'string' && (rarity === 'head' || isRarity(rarity)),
            ),
        ),
      'reveal',
    )
  if (!('offers' in s)) return
  if (phase === 'wish') {
    check(
      typeof s.summary === 'string' && s.iqChanges?.every(([, delta]) => Number.isSafeInteger(delta)),
      'round results',
    )
    checkIds(
      'IQ changes',
      s.iqChanges!.map(([id]) => id),
      players.map((p) => p.id),
      true,
    )
  }
  checkIds(
    'choices',
    s.offers.map((o) => o.playerId),
    phase === 'wish' ? players.map((p) => p.id) : [genie],
    true,
  )
  check(
    s.offers.some((o) => !o.prompt.locked),
    'pending choice',
  )
  for (const { playerId, ids, prompt, wishSlots } of s.offers) {
    const player = players.find((p) => p.id === playerId)!
    const eligible =
      phase === 'wish' ? eligibleWishes(games[game], player, genie, players.length - 1, twist) : []
    const pool =
      phase === 'game'
        ? Object.keys(games)
        : phase === 'twist'
          ? games[game].twists.map((t) => t.id)
          : eligible.map((w) => w.id)
    const size = phase === 'wish' ? (sideOf(playerId, genie) === winner ? 3 : 5) : pool.length
    const picks = player.hasOrangeHead ? 2 : 1
    check(ids.length === size, 'offer size')
    if (wishSlots !== undefined) {
      const others = teammates(players, genie, playerId)
      check(
        phase === 'wish' &&
          updateDraft(
            { ...prompt, items: ids.map((name) => ({ name })), picks, locked: false },
            wishSlots,
            true,
          ) &&
          wishSlots.some((slot) => ids[slot] === 'nakama'),
        'nakama wishes',
      )
      check(
        prompt.picks === 1 &&
          prompt.items.length === others.length &&
          others.every((p, i) => prompt.items[i].name === p.name),
        'nakama choices',
      )
    } else check(prompt.items.length === size && prompt.picks === picks, 'offer size')
    if (phase === 'wish' && playerId !== genie && !player.iq && !player.hasOrangeHead)
      check(
        ids.every((id) => id === 'head'),
        'forced head',
      )
    else checkIds('offered wishes', ids, pool)
    if (phase === 'wish' && !wishSlots) {
      check(
        ids.every(
          (id, i) =>
            prompt.items[i].rarity === (id === 'head' ? 'head' : eligible.find((w) => w.id === id)!.rarity),
        ),
        'wish rarity',
      )
    }
    check(
      typeof prompt.locked === 'boolean' &&
        updateDraft({ ...prompt, locked: false }, prompt.draft, prompt.locked),
      'draft',
    )
  }
}
