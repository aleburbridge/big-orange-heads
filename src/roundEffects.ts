import { adjustStat } from './players'
import type { Emit, Player, Round, RoundEffect, RoundPlayer } from './types'

// A minigame sees starting conditions. Relics can still change the live roster during play.
export function roundRoster(players: readonly Player[], genieId: string): RoundPlayer[] {
  return players.map(({ id, name, mask, hasOrangeHead, stats }) => ({
    id,
    name,
    ...(id === genieId && mask && { mask }),
    hasOrangeHead,
    stats: { ...stats },
  }))
}

// A delayed callback must never update the next round, even if it retained adjust.
export function applyResult(players: readonly Player[], emit: Emit, effect?: RoundEffect) {
  if (!effect) return
  let active = true
  try {
    effect((id, stat, delta) => {
      if (!active || !Number.isFinite(delta)) return
      const player = players.find((p) => p.id === id)
      if (player) adjustStat(player, emit, stat, delta)
    })
  } finally {
    active = false
  }
}

// Only games using the progressive IQ penalty opt into this rule.
export function penalty(
  round: Pick<Round, 'players' | 'roundNumber'>,
  config: { baseIqLoss: number; iqLossGrowthPercentPerRound: number },
): RoundEffect {
  const loss = Math.round(
    (config.baseIqLoss * (100 + (round.roundNumber - 1) * config.iqLossGrowthPercentPerRound)) / 100,
  )
  return (adjust) => {
    for (const p of round.players) adjust(p.id, 'iq', -loss)
  }
}
