import { minPlayers } from './gameState'
import { defaultMask, masks, type Mask } from './genie/selection'
import type { Seat } from './net'

export const hosted = import.meta.env.MODE === 'pages'
export type LobbySeat = Seat & {
  mask: Mask
  waves: number
  tilt?: number
  seq?: number
  pendingJoin?: boolean
}

// A mask belongs to the seat. A new connection starts its own motion sequence.
export function applyRoster(previous: LobbySeat[], incoming: Seat[]) {
  const changed =
    previous.length !== incoming.length ||
    incoming.some((p, i) => p.id !== previous[i].id || p.connected !== previous[i].connected)
  const used = new Set(previous.filter((p) => incoming.some((s) => s.id === p.id)).map((p) => p.mask))
  const available = [defaultMask, ...(Object.keys(masks) as Mask[])]
  let joined = 0
  const seats = incoming.map((seat): LobbySeat => {
    const prior = previous.find((p) => p.id === seat.id)
    const firstJoin = !prior || prior.pendingJoin
    if (firstJoin && seat.connected) joined++
    if (prior?.connected && seat.connected) return { ...prior, ...seat }
    const mask = prior?.mask ?? available.find((m) => !used.has(m))!
    used.add(mask)
    return { ...seat, mask, waves: 0, ...(firstJoin && !seat.connected && { pendingJoin: true }) }
  })
  return { seats, changed, joined }
}

export function lobbyStatus(seats: readonly Seat[]) {
  if (!seats.length) return
  const needed = minPlayers - seats.length
  if (needed > 0) return `${needed} more ${needed === 1 ? 'player' : 'players'} needed`
  if (seats.some((seat) => !seat.connected)) return 'Waiting for disconnected phones'
}
