import { minPlayers, playerRange } from './gameState'
import { defaultMask, masks, type Mask } from './genie/selection'
import type { Seat } from './net'

export const hosted = import.meta.env.MODE === 'pages'
export type LobbySeat = Seat & { mask: Mask; waves: number; tilt?: number; seq?: number }

// A mask belongs to the seat. A new connection starts its own motion sequence.
export function applyRoster(previous: LobbySeat[], incoming: Seat[]) {
  const changed =
    previous.length !== incoming.length ||
    incoming.some((p, i) => p.id !== previous[i].id || p.connected !== previous[i].connected)
  const used = new Set(previous.filter((p) => incoming.some((s) => s.id === p.id)).map((p) => p.mask))
  const available = [defaultMask, ...(Object.keys(masks) as Mask[])]
  const seats = incoming.map((seat): LobbySeat => {
    const prior = previous.find((p) => p.id === seat.id)
    if (prior?.connected && seat.connected) return { ...prior, ...seat }
    const mask = prior?.mask ?? available.find((m) => !used.has(m))!
    used.add(mask)
    return { ...seat, mask, waves: 0 }
  })
  return { seats, changed }
}

export function lobbyStatus(seats: readonly Seat[]) {
  if (!seats.length) return `${playerRange} players · One phone each`
  const needed = minPlayers - seats.length
  if (needed > 0) return `${needed} more ${needed === 1 ? 'player' : 'players'} needed`
  if (seats.some((seat) => !seat.connected)) return 'Waiting for disconnected phones'
}
