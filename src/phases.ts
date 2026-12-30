import type { GameState, Intermission } from './gameState'
import type { Player, Options } from './types'
import { updateDraft, type Prompt, type Choice } from './prompts'
import type { Relic } from './bonus'
import { type createWishes, displayWish } from './wishes'
import { openCopyShop } from './wishes/copyShop'

type Prompts = Map<string, Prompt>
type Ballot = { id: string; label: string }
export type Decision =
  | { phase: 'wish'; prompts: Prompts; iqChanges: Map<string, number> }
  | { phase: 'partner'; prompts: Prompts; candidates: Map<string, string[]> }
  | { phase: 'vote'; prompts: Prompts; ballots: Ballot[] }
  | { phase: 'relic'; prompts: Prompts; rewards: Map<string, Relic[]> }

export type Stage =
  | { phase: 'spin' | 'reveal' | 'handoff' | 'victory' }
  | { phase: 'ready'; ready: Set<string>; shop: ReturnType<typeof openCopyShop> }
  | { phase: 'playing'; ready: Set<string>; started: number }
  | Decision

type Context = {
  roundId: string
  options: Options
  wishes: ReturnType<typeof createWishes>
  losers: readonly Player[]
}

// A live deal and a restored deal share exactly the same private display and routing rules.
export function enterPhase(context: Context, state: Intermission, ready: string[] = []): Stage {
  const { roundId, options, wishes } = context
  const prompts: Prompts = new Map()
  function prompt(id: string, items: Choice[], picks = 1, title?: string) {
    prompts.set(id, {
      id: roundId + '/' + state.phase + '/' + id,
      items,
      picks,
      title,
      draft: [],
      locked: false,
    })
  }

  let decision: Decision
  switch (state.phase) {
    case 'spin':
    case 'handoff':
    case 'reveal':
    case 'victory':
      return { phase: state.phase }
    case 'ready':
      return {
        phase: 'ready',
        ready: new Set(ready),
        shop: openCopyShop(roundId, options.balance, wishes, state.shop),
      }
    case 'wish':
      for (const offer of wishes.offers())
        prompt(
          offer.playerId,
          offer.cards.map((card) => displayWish(card)),
          offer.picks,
        )
      decision = { phase: 'wish', prompts, iqChanges: new Map(state.iqChanges) }
      break
    case 'partner': {
      const candidates = new Map<string, string[]>()
      for (const choice of wishes.partnerChoices()) {
        candidates.set(
          choice.playerId,
          choice.candidates.map((p) => p.id),
        )
        prompt(
          choice.playerId,
          choice.candidates.map((p) => ({ name: p.name })),
          1,
          choice.wish,
        )
      }
      decision = { phase: 'partner', prompts, candidates }
      break
    }
    case 'vote':
      for (const player of context.losers)
        prompt(
          player.id,
          state.ballots.map((b) => ({ name: b.label })),
        )
      decision = { phase: 'vote', prompts, ballots: structuredClone(state.ballots) }
      break
    case 'relic': {
      const rewards = new Map(structuredClone(state.rewards))
      for (const [id, items] of rewards) prompt(id, items)
      decision = { phase: 'relic', prompts, rewards }
      break
    }
  }
  for (const [id, choice] of state.choices) {
    const p = prompts.get(id)
    if (!p || !updateDraft(p, choice.draft, choice.locked)) throw Error('Invalid saved choice for ' + id)
  }
  return decision
}

function drafts(prompts: Prompts): Extract<GameState, { phase: 'wish' }>['choices'] {
  return Array.from(prompts, ([id, { draft, locked }]) => [id, { draft: [...draft], locked }])
}

export function savePhase(stage: Stage): Intermission {
  switch (stage.phase) {
    case 'playing':
      throw Error('Cannot checkpoint a running minigame')
    case 'ready':
      return { phase: 'ready', shop: stage.shop.checkpoint() }
    case 'wish':
      return { phase: 'wish', choices: drafts(stage.prompts), iqChanges: [...stage.iqChanges] }
    case 'partner':
      return { phase: 'partner', choices: drafts(stage.prompts) }
    case 'vote':
      return { phase: 'vote', choices: drafts(stage.prompts), ballots: stage.ballots }
    case 'relic':
      return { phase: 'relic', choices: drafts(stage.prompts), rewards: [...stage.rewards] }
    default:
      return { phase: stage.phase }
  }
}
