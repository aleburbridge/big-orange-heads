import { minPlayers, validSize } from './gameState'
import type { Mask } from './genie/selection'
import type { Seat } from './net'

export const hosted = import.meta.env.MODE === 'pages'
export type LobbySeat = Seat & {
  mask?: Mask
  waves: number
  pendingJoin?: boolean
  tilt?: number
  seq?: number
}

// A mask belongs to the seat. A new connection starts its own motion sequence.
export function applyRoster(previous: LobbySeat[], incoming: Seat[]) {
  const changed =
    previous.length !== incoming.length ||
    incoming.some((p, i) => p.id !== previous[i].id || p.connected !== previous[i].connected)
  let joined = 0
  const seats = incoming.map((seat): LobbySeat => {
    const prior = previous.find((p) => p.id === seat.id)
    const firstJoin = !prior || prior.pendingJoin
    if (firstJoin && seat.connected) joined++
    if (prior?.connected && seat.connected) return { ...prior, ...seat }
    return {
      ...seat,
      mask: prior?.mask,
      waves: 0,
      ...(firstJoin && !seat.connected && { pendingJoin: true }),
    }
  })
  return { seats, changed, joined }
}

export function canStartLobby(seats: readonly LobbySeat[]) {
  return validSize(seats.length) && seats.every((seat) => seat.connected && seat.mask)
}

export function lobbyStatus(seats: readonly LobbySeat[]) {
  if (!seats.length) return
  const needed = minPlayers - seats.length
  if (needed > 0) return `${needed} more ${needed === 1 ? 'player' : 'players'} needed`
  if (seats.some((seat) => !seat.connected)) return 'Waiting for disconnected phones'
  const picking = seats.filter((seat) => !seat.mask).length
  if (picking) return `Waiting for ${picking} ${picking === 1 ? 'player' : 'players'} to choose a Genie mask`
}
