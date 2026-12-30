import type { Emit, Options, Player, PlayerState, Random, Stat } from './types'
import { check } from './checkpoint'

export function validatePlayer(player: PlayerState, stats: Options['startingStats']) {
  check(
    typeof player.id === 'string' && player.id.length && typeof player.name === 'string',
    'player identity',
  )
  check(
    Object.keys(stats).every((key) => Number.isFinite(player.stats[key as Stat])),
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

// Reward sources share the same contract even when a stat is locked or clamped.
export function adjustStat(player: Player, emit: Emit, stat: Stat, amount: number) {
  if (stat === 'iq' && player.hasOrangeHead) return 0
  const before = player.stats[stat]
  player.stats[stat] += amount
  const actual = player.stats[stat] - before
  if (actual > 0) emit(stat + '.gained', { playerId: player.id, gain: actual })
  return actual
}

export function createPlayer(id: string, name: string, stats: Options['startingStats']): Player {
  let iq = Math.max(0, stats.iq)
  let gold = Math.max(0, stats.gold)
  let head = false
  return {
    id,
    name,
    checkpoint() {
      return {
        id,
        name: this.name,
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
  const player = createPlayer(saved.id, saved.name, saved.stats)
  player.hasOrangeHead = saved.hasOrangeHead
  player.wishIds = [...saved.wishIds]
  player.relicIds = [...saved.relicIds]
  return player
}

/** Compare the current roster before removing any head or granting Severance Pay. */
export function chooseGenie(players: readonly Player[], rng: Random): string {
  let leaders = players
  for (const stat of ['genieousness', 'iq', 'strength', 'piousness'] as const) {
    if (leaders.length === 1) break
    const best = Math.max(...leaders.map((player) => player.stats[stat]))
    leaders = leaders.filter((player) => player.stats[stat] === best)
  }
  return leaders[leaders.length === 1 ? 0 : Math.floor(rng() * leaders.length)].id
}
