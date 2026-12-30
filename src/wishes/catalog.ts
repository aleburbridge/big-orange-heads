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
type Score = { genieWins: number; humanWins: number }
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
  add(
    'leftmostWish',
    'Leftmost Wish',
    `Every time you choose wish #1, gain ${left.iq} IQ.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId === owner.id && pick.slot === 0) gain(owner, emit, 'iq', left.iq * copies())
      })
    },
  )

  const middle = w.middleManagement
  add(
    'middleManagement',
    'Middle Management',
    `Whenever you pick the middle wish, collect ${middle.gold} gold for your administrative work.`,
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
    `Whenever another player picks a wish you already own, gain ${share.respect} respect.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId !== owner.id && owner.wishIds.includes(pick.wishId)) {
          gain(owner, emit, 'respect', share.respect * copies())
        }
      })
    },
  )

  const fluent = w.fluentInWingdings
  add(
    'fluentInWingdings',
    'Fluent in Wingdings',
    `Whenever you choose a wish written in Wingdings, gain ${fluent.genieousness} Genieousness.`,
    (owner, on, emit, copies) => {
      on<PickEvent>('wish.chosen', (pick) => {
        if (pick.playerId === owner.id && pick.wingdings) {
          gain(owner, emit, 'genieousness', fluent.genieousness * copies())
        }
      })
    },
  )

  const fresh = w.freshlySqueezed
  add(
    'freshlySqueezed',
    'Freshly Squeezed',
    `Whenever another player gets a big orange head, collect ${fresh.gold} gold.`,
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
    `Whenever you stop being the Genie, collect ${severance.gold} gold and gain ${severance.luck} luck.`,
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
    `Win a minigame immediately after losing one to gain ${comeback.strength} strength.`,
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

  const voted = w.iVotedForTheOtherOne
  add(
    'iVotedForTheOtherOne',
    'I Voted for the Other One',
    `Whenever you vote for one modifier and your side draws another, gain ${voted.genieousness} Genieousness.`,
    (owner, on, emit, copies) => {
      on<Vote>('modifier.drawn', ({ selectedId, votesByPlayer }) => {
        if (Object.hasOwn(votesByPlayer, owner.id) && votesByPlayer[owner.id] !== selectedId) {
          gain(owner, emit, 'genieousness', voted.genieousness * copies())
        }
      })
    },
  )

  const swept = w.sweptUnderTheRug
  add(
    'sweptUnderTheRug',
    'Swept Under the Rug',
    `Whenever your side loses a set 0–3, gain ${swept.luck} luck.`,
    (owner, on, emit, copies) => {
      on<Score & { losers: string[] }>('set.ended', ({ genieWins, humanWins, losers }) => {
        if (
          losers.includes(owner.id) &&
          Math.min(genieWins, humanWins) === 0 &&
          Math.max(genieWins, humanWins) === 3
        ) {
          gain(owner, emit, 'luck', swept.luck * copies())
        }
      })
    },
  )

  const wealth = w.suddenWealth
  add(
    'suddenWealth',
    'Sudden Wealth',
    `Whenever a set reaches 2–2, collect ${wealth.gold} gold before the deciding minigame.`,
    (owner, on, emit, copies) => {
      on<Score>('set.scored', ({ genieWins, humanWins }) => {
        if (genieWins === 2 && humanWins === 2) gain(owner, emit, 'gold', wealth.gold * copies())
      })
    },
  )

  const prayers = w.thoughtsAndPrayers
  add(
    'thoughtsAndPrayers',
    'Thoughts and Prayers',
    `Every ${prayers.lossesRequired} minigame losses, gain ${prayers.piousness} piousness. It might just break a tie for Genie.`,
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

  const employee = w.employeeOfTheMonth
  add(
    'employeeOfTheMonth',
    'Employee of the Month',
    `Complete ${employee.tasksRequired} relic tasks to earn ${employee.genieousness} Genieousness. Repeat for more!`,
    stateful(
      () => ({ tasks: 0 }),
      (s) => count(s.tasks) && s.tasks < employee.tasksRequired,
      (owner, on, emit, copies, progress) => {
        on<{ playerId: string }>('relic.completed', (event) => {
          if (event.playerId !== owner.id) return
          progress.tasks++
          if (progress.tasks < employee.tasksRequired) return
          progress.tasks = 0
          gain(owner, emit, 'genieousness', employee.genieousness * copies())
        })
      },
    ),
  )

  const nakama = w.myNakama
  add(
    'myNakama',
    'My Nakama',
    `Choose a partner. Each time they gain strength, gain ${nakama.strength} permanent strength. Lose 1 IQ per ${nakama.strengthPerIqLoss} strength gained this way.`,
    myNakama(nakama),
  )

  return cards
}
