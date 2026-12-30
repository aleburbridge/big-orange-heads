import type { Options, Player } from '../types'
import { check, checkIds, count } from '../checkpoint'

export type ShopState = [string, number][]

export function validateShop(saved: ShopState, ids: string[], ready: string[], limit: number) {
  checkIds(
    'shop seats',
    saved.map(([id]) => id),
    ids,
  )
  const remaining = new Map(saved)
  check(
    saved.every(([, left]) => count(left) && left <= limit),
    'shop purchase limit',
  )
  check(
    ready.every((id) => (remaining.get(id) ?? limit) === 0),
    'shop still open after Ready',
  )
}

// Each Ready phase has a fresh shop. Closing a seat survives a controller reconnect.
export function openCopyShop(
  roundId: string,
  { wishCopyPriceGold: price, wishCopiesPerRound: limit }: Options['balance'],
  { grant, canCopy }: { grant: (player: Player, wishId: string) => void; canCopy: (id: string) => boolean },
  saved: ShopState = [],
) {
  const remaining = new Map(saved)

  function offer(player: Player) {
    const left = remaining.get(player.id) ?? limit
    if (!left || !player.wishIds.some(canCopy)) return
    // A successful purchase changes the offer ID, so retries cannot spend twice.
    return { id: roundId + '/copy/' + player.id + '/' + (limit - left), price, remaining: left }
  }

  function buy(player: Player, offerId: unknown, wishId: unknown) {
    const current = offer(player)
    if (!current || current.id !== offerId || player.stats.gold < price) return false
    if (typeof wishId !== 'string' || !player.wishIds.includes(wishId) || !canCopy(wishId)) return false
    // Reuse the existing listener and its progress without drawing from the deck.
    grant(player, wishId)
    player.stats.gold -= price
    remaining.set(player.id, current.remaining - 1)
    return true
  }

  function close(playerId: string) {
    remaining.set(playerId, 0)
  }

  return { offer, buy, close, checkpoint: (): ShopState => [...remaining] }
}
