import type { Options, Player } from '../types'
import type { Services, Saved } from './services'
import { check, count } from '../checkpoint'
import { adjustStat } from '../players'

export type Prediction = { event: 'loss' | 'genie'; target: string; multiplier: number }
type Wager = Prediction & { owner: Player; amount: number }

export type WagerState = { wagers: Saved<Wager>[] }
export function initialWagers(): WagerState {
  return { wagers: [] }
}
function validPrediction(p: Prediction, ids: string[]) {
  return ids.includes(p.target) && ['genie', 'loss'].includes(p.event) && [2, 3].includes(p.multiplier)
}
function validAmount(amount: unknown, options: Options): amount is number {
  return (
    typeof amount === 'number' &&
    count(amount) &&
    amount > 0 &&
    amount % options.popups.betNow.wagerStepGold === 0
  )
}
export function validateWagers(
  { wagers }: WagerState,
  ids: string[],
  options: Options,
  ended: boolean,
  genie: string,
  prediction?: Prediction,
) {
  const valid = (p: Prediction) => validPrediction(p, ids) && (p.event !== 'genie' || p.target !== genie)
  if (ended) check(!wagers.length, 'outstanding wagers after victory')
  if (prediction) check(valid(prediction), 'bet prediction')
  for (const w of wagers) check(ids.includes(w.owner) && valid(w) && validAmount(w.amount, options), 'wager')
}

export function createWagers(
  { options, players, genie, player, emit, random, notify }: Services,
  saved: WagerState,
) {
  const wagers = new Set<Wager>(saved.wagers.map((w) => ({ ...w, owner: player(w.owner) })))

  function predict(owner: Player): { label: string; prediction: Prediction } {
    const { doubleWeight, tripleWeight } = options.popups.betNow
    const multiplier = random() * (doubleWeight + tripleWeight) < doubleWeight ? 2 : 3
    const roll = random()
    const event = random() < 0.5 ? 'loss' : 'genie'
    const eligible = event === 'genie' ? players.filter((p) => p.id !== genie()) : players
    const target = eligible[Math.floor(roll * eligible.length)]
    const who = target === owner ? 'You' : target.name
    const label =
      who + (event === 'loss' ? ' will lose the next minigame.' : ' will win the next Genie Showdown.')
    return { label, prediction: { event, target: target.id, multiplier } }
  }

  function place(owner: Player, prediction: Prediction, amount: unknown) {
    if (!validAmount(amount, options) || amount > owner.stats.gold) return false
    owner.stats.gold -= amount
    wagers.add({ ...prediction, owner, amount })
    notify(owner, `Bet placed · ${amount} gold`)
    return true
  }
  function settle(event: Prediction['event'], targets: string[]) {
    for (const wager of wagers) {
      if (wager.event !== event) continue
      wagers.delete(wager)
      const { owner, target, amount, multiplier } = wager
      if (targets.includes(target)) {
        adjustStat(owner, emit, 'gold', amount * multiplier)
        notify(owner, `Bet won · ${amount * multiplier} gold paid`)
      } else notify(owner, `Bet lost · ${amount} gold`)
    }
  }

  function dispose() {
    for (const { owner, amount } of wagers) owner.stats.gold += amount
    wagers.clear()
  }
  function checkpoint(): WagerState {
    return { wagers: Array.from(wagers, (w) => ({ ...w, owner: w.owner.id })) }
  }
  return { predict, place, settle, checkpoint, dispose }
}
