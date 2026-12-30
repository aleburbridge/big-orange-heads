import type { Player } from '../types'
import type { Services } from './services'
import { checkIds } from '../checkpoint'
import { adjustStat } from '../players'

export type DragonState = { dragons: string[]; declined: string[]; waitingForDragon: string[] }
export function initialDragons(): DragonState {
  return { dragons: [], declined: [], waitingForDragon: [] }
}
export function validateDragons(saved: DragonState, ids: string[], pending?: string) {
  checkIds(
    'dragon seats',
    [...saved.dragons, ...saved.declined, ...saved.waitingForDragon, ...(pending ? [pending] : [])],
    ids,
  )
}

export function createDragons(
  { options: { balance }, players, player, emit, notify }: Services,
  saved: DragonState,
) {
  const dragons = new Set(saved.dragons.map(player))
  const declined = new Set(saved.declined.map(player))
  const waitingForDragon = new Set(saved.waitingForDragon.map(player))

  function update(offered?: Player) {
    // Preserve the order players crossed the threshold, even during play or
    // another popup. An interrupted purchase goes to the back of the queue.
    for (const p of players) {
      const pending = offered === p
      if (!pending && !dragons.has(p) && !declined.has(p) && p.stats.gold >= balance.dragonPriceGold)
        waitingForDragon.add(p)
      else waitingForDragon.delete(p)
    }
  }
  function next() {
    const owner = waitingForDragon.values().next().value
    if (owner) waitingForDragon.delete(owner)
    return owner
  }
  function buy(owner: Player) {
    if (dragons.has(owner) || owner.stats.gold < balance.dragonPriceGold) return false
    dragons.add(owner)
    owner.stats.gold -= balance.dragonPriceGold
    adjustStat(owner, emit, 'strength', balance.dragonStrengthBonus)
    notify(owner, `Dragon hired · +${balance.dragonStrengthBonus} strength`)

    return true
  }
  function checkpoint(): DragonState {
    const ids = (group: Set<Player>) => Array.from(group, (p) => p.id)
    return { dragons: ids(dragons), declined: ids(declined), waitingForDragon: ids(waitingForDragon) }
  }
  function dispose() {
    dragons.clear()
    declined.clear()
    waitingForDragon.clear()
  }
  return {
    update,
    next,
    buy,
    decline: (owner: Player) => {
      declined.add(owner)
    },
    roundEnded: () => declined.clear(),
    checkpoint,
    dispose,
  }
}
