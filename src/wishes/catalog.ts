import type { Options } from '../types'
import { count } from '../checkpoint'
import { stateful, type Behavior, type Wish } from './behavior'
import { myNakama } from './myNakama'
export type { Wish, WishProgress } from './behavior'
import { adjustStat as gain } from '../players'

export type Rarity = keyof Options['deck']['rarityWeights']
export type Card = { id: string; name: string; text: string; rarity: Rarity } & Behavior
export type PickEvent = {
  playerId: string
  wishId: string
  slot: number
  optionCount: number
  wingdings: boolean
}
type Result = { winners: string[]; losers: string[] }
export type ProgressReward = { playerId: string; copies: number }
export const wishReward = { genieousness: 5, humanity: 1 }
type Vote = { selectedId: string; votesByPlayer: Record<string, string> }

export function createCatalog(w: Options['wishes']): Card[] {
  const cards: Card[] = []
  function add(id: keyof typeof w, name: string, text: string, effect: Wish | Behavior) {
    const behavior: Behavior =
      typeof effect === 'function'
        ? { initial: () => ({}), valid: (s) => !Object.keys(s).length, activate: effect }
        : effect
    cards.push({ id, name, text, rarity: w[id].rarity as Rarity, ...behavior })
  }

  const left = w.leftmostWish
  add('leftmostWish', 'Leftmost Wish', `Pick wish #1 for +${left.iq} IQ.`, (owner, on, emit, copies) => {
    on<PickEvent>('wish.chosen', (pick) => {
      if (pick.playerId === owner.id && pick.slot === 0) gain(owner, emit, 'iq', left.iq * copies())
    })
  })

  const middle = w.middleManagement
  add(
    'middleManagement',
    'Middle Management',
    `Pick the middle wish for +${middle.gold} gold.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId === owner.id && pick.slot === (pick.optionCount - 1) / 2) {
          gain(owner, emit, 'gold', middle.gold * copies())
        }
      })
    },
  )

  const share = w.illHaveWhatTheyreHaving
  add(
    'illHaveWhatTheyreHaving',
    'I’ll Have What They’re Having',
    `+${share.respect} respect when someone picks a wish you own.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId !== owner.id && owner.wishIds.includes(pick.wishId)) {
          gain(owner, emit, 'respect', share.respect * copies())
        }
      })
    },
  )

  add(
    'fluentInWingdings',
    'Fluent in Wingdings',
    `Pick a wish with symbols for +${wishReward.genieousness} shared Genieousness or +${wishReward.humanity} Humanity as Genie.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId === owner.id && pick.wingdings) {
          emit('wish.progress', { playerId: owner.id, copies: copies() } satisfies ProgressReward)
        }
      })
    },
  )

  const fresh = w.freshlySqueezed
  add(
    'freshlySqueezed',
    'Freshly Squeezed',
    `+${fresh.gold} gold when someone else gets an orange head.`,
    (owner, on, emit, copies) => {
      on<{ playerId: string }>('head.gained', (event) => {
        if (event.playerId !== owner.id) gain(owner, emit, 'gold', fresh.gold * copies())
      })
    },
  )

  const severance = w.severancePay
  add(
    'severancePay',
    'Severance Pay',
    `Leave the Genie role with +${severance.gold} gold and +${severance.luck} luck.`,
    (owner, on, emit, copies) => {
      on<{ previousId: string; nextId: string }>('genie.changed', (event) => {
        if (event.previousId !== owner.id || event.nextId === owner.id) return
        gain(owner, emit, 'gold', severance.gold * copies())
        gain(owner, emit, 'luck', severance.luck * copies())
      })
    },
  )

  const comeback = w.theComebackKid
  add(
    'theComebackKid',
    'The Comeback Kid',
    `Lost a round? Win the next for +${comeback.strength} strength.`,
    stateful(
      () => ({ lostLast: false }),
      (s) => typeof s.lostLast === 'boolean',
      (owner, on, emit, copies, progress) => {
        on<Result>('round.ended', (event) => {
          if (progress.lostLast && event.winners.includes(owner.id))
            gain(owner, emit, 'strength', comeback.strength * copies())
          progress.lostLast = event.losers.includes(owner.id)
        })
      },
    ),
  )

  add(
    'iVotedForTheOtherOne',
    'I Voted for the Other One',
    `+${wishReward.genieousness} shared Genieousness if your perk loses the vote.`,
    (owner, on, emit, copies) => {
      on<Vote>('modifier.drawn', ({ selectedId, votesByPlayer }) => {
        if (Object.hasOwn(votesByPlayer, owner.id) && votesByPlayer[owner.id] !== selectedId) {
          emit('wish.progress', { playerId: owner.id, copies: copies() } satisfies ProgressReward)
        }
      })
    },
  )

  const prayers = w.thoughtsAndPrayers
  add(
    'thoughtsAndPrayers',
    'Thoughts and Prayers',
    `+${prayers.piousness} piousness every ${prayers.lossesRequired} losses.`,
    stateful(
      () => ({ losses: 0 }),
      (s) => count(s.losses) && s.losses < prayers.lossesRequired,
      (owner, on, emit, copies, progress) => {
        on<Result>('round.ended', (event) => {
          if (!event.losers.includes(owner.id)) return
          progress.losses++
          if (progress.losses < prayers.lossesRequired) return
          progress.losses = 0
          gain(owner, emit, 'piousness', prayers.piousness * copies())
        })
      },
    ),
  )

  const nakama = w.myNakama
  add(
    'myNakama',
    'My Nakama',
    `Gain ${nakama.strength} strength when your partner gets stronger. Lose 1 IQ per ${nakama.strengthPerIqLoss} gained.`,
    myNakama(nakama),
  )

  return cards
}
