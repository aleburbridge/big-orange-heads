import type { Emit, Options, Player, PlayerState, Stat } from './types'
import { isMask, type Mask } from './genie/selection'
import { check } from './checkpoint'

const personalStats: readonly Stat[] = ['iq', 'strength', 'piousness', 'love', 'respect', 'luck', 'gold']

export function validateStartingStats(stats: Options['startingStats']) {
  for (const key of Object.keys(stats ?? {})) {
    if (!personalStats.some((stat) => stat === key)) throw Error('Unknown option startingStats.' + key)
  }
  for (const stat of personalStats) {
    const value = stats?.[stat]
    if (!Number.isSafeInteger(value) || ((stat === 'iq' || stat === 'gold') && value < 0))
      throw Error('Invalid option startingStats.' + stat)
  }
}

export function validatePlayer(player: PlayerState) {
  check(
    typeof player.id === 'string' && player.id.length && typeof player.name === 'string',
    'player identity',
  )
  check(player.mask === undefined || isMask(player.mask), 'player mask')
  check(
    personalStats.length === Object.keys(player.stats).length &&
      personalStats.every((stat) => Number.isFinite(player.stats[stat])),
    'stats for ' + player.id,
  )
  check(
    player.stats.gold >= 0 &&
      player.stats.iq >= 0 &&
      typeof player.hasOrangeHead === 'boolean' &&
      (!player.hasOrangeHead || player.stats.iq === 0),
    'IQ or gold for ' + player.id,
  )
}

function unlocked(player: Player, stat: Stat) {
  return stat !== 'iq' || !player.hasOrangeHead
}
export function rewardStats(player: Player) {
  return personalStats.filter((stat) => unlocked(player, stat))
}

// Reward sources share the same contract even when a stat is locked or clamped.
export function adjustStat(player: Player, emit: Emit, stat: Stat, amount: number) {
  if (!unlocked(player, stat)) return 0
  const before = player.stats[stat]
  player.stats[stat] += amount
  const actual = player.stats[stat] - before
  if (actual > 0) emit(stat + '.gained', { playerId: player.id, gain: actual })
  return actual
}

export function createPlayer(id: string, name: string, stats: Options['startingStats'], mask?: Mask): Player {
  let iq = Math.max(0, stats.iq)
  let gold = Math.max(0, stats.gold)
  let head = false
  return {
    id,
    name,
    mask,
    checkpoint() {
      return {
        id,
        name: this.name,
        ...(mask && { mask }),
        stats: { ...this.stats },
        hasOrangeHead: head,
        wishIds: [...this.wishIds],
        relicIds: [...this.relicIds],
      }
    },
    wishIds: [],
    relicIds: [],
    get hasOrangeHead() {
      return head
    },
    set hasOrangeHead(value) {
      head = value
      if (head) iq = 0
    },
    stats: {
      ...stats,
      get iq() {
        return iq
      },
      set iq(value) {
        iq = head ? 0 : Math.max(0, value)
      },
      get gold() {
        return gold
      },
      set gold(value) {
        gold = Math.max(0, value)
      },
    },
  }
}

export function restorePlayer(saved: PlayerState): Player {
  const player = createPlayer(saved.id, saved.name, saved.stats, saved.mask)
  player.hasOrangeHead = saved.hasOrangeHead
  player.wishIds = [...saved.wishIds]
  player.relicIds = [...saved.relicIds]
  return player
}
