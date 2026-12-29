import type { Emit, On, Options, Player, Stat } from '../types'

export type Rarity = keyof Options['deck']['rarityWeights']
export type Wish = (owner: Player, on: On, emit: Emit, copies: () => number) => void
export type Card = { id: string; name: string; text: string; rarity: Rarity; activate: Wish }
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

// A locked stat can reject a write. Only the change that actually happened is a gain.
function gain(player: Player, emit: Emit, stat: Stat, amount: number) {
  const before = player.stats[stat]
  player.stats[stat] += amount
  const actual = player.stats[stat] - before
  if (actual > 0) emit(stat + '.gained', { playerId: player.id, gain: actual })
}

export function createCatalog(w: Options['wishes']): Card[] {
  const cards: Card[] = []
  function add(id: keyof typeof w, name: string, text: string, activate: Wish) {
    cards.push({ id, name, text, rarity: w[id].rarity as Rarity, activate })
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
    (owner, on, emit, copies) => {
      let lostLast = false
      on<Result>('round.ended', (event) => {
        if (lostLast && event.winners.includes(owner.id))
          gain(owner, emit, 'strength', comeback.strength * copies())
        lostLast = event.losers.includes(owner.id)
      })
    },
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
    (owner, on, emit, copies) => {
      let losses = 0
      on<Result>('round.ended', (event) => {
        if (!event.losers.includes(owner.id)) return
        if (++losses < prayers.lossesRequired) return
        losses = 0
        gain(owner, emit, 'piousness', prayers.piousness * copies())
      })
    },
  )

  const employee = w.employeeOfTheMonth
  add(
    'employeeOfTheMonth',
    'Employee of the Month',
    `Complete ${employee.tasksRequired} relic tasks to earn ${employee.genieousness} Genieousness. Repeat for more!`,
    (owner, on, emit, copies) => {
      let tasks = 0
      on<{ playerId: string }>('relic.completed', (event) => {
        if (event.playerId !== owner.id) return
        if (++tasks < employee.tasksRequired) return
        tasks = 0
        gain(owner, emit, 'genieousness', employee.genieousness * copies())
      })
    },
  )

  return cards
}
