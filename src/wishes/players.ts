import type { Options, Player, Random } from '../types'

export function createPlayer(id: string, name: string, stats: Options['startingStats']): Player {
  let iq = Math.max(0, stats.iq)
  let gold = Math.max(0, stats.gold)
  let head = false
  return {
    id,
    name,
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
