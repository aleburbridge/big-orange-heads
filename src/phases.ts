import { rematchOptions } from './progressionRules'
import type { Game, Side } from './types'
import type { GameState, Intermission, Reveal } from './gameState'
import type { Player } from './types'
import { updateDraft, type Prompt, type Choice } from './prompts'
import { type createWishes, displayWish } from './wishes'

type Prompts = Map<string, Prompt>
type Ballot = { id: string; label: string }
export type Decision =
  | {
      phase: 'wish'
      ballots: readonly Ballot[]
      prompts: Prompts
      iqChanges: Map<string, number>
      summary: string
    }
  | { phase: 'partner'; prompts: Prompts; candidates: Map<string, string[]>; reveal: Reveal }
  | { phase: 'vote'; prompts: Prompts; ballots: Ballot[] }

export type Stage =
  | { phase: 'spin' | 'victory' }
  | Extract<Intermission, { phase: 'reveal' | 'handoff' }>
  | { phase: 'ready' | 'showdownReady'; ready: Set<string> }
  | { phase: 'playing' | 'showdown'; ready: Set<string>; started: number }
  | Decision

type Context = {
  currentGame: Game
  winner?: Side
  humanWins: number
  genieWins: number
  roundId: string
  wishes: ReturnType<typeof createWishes>
  losers: readonly Player[]
}

// A live deal and a restored deal share exactly the same private display and routing rules.
export function enterPhase(context: Context, state: Intermission, ready: string[] = []): Stage {
  const { wishes } = context
  const prompts: Prompts = new Map()
  function prompt(id: string, items: Choice[], picks = 1, title?: string) {
    prompts.set(id, {
      id: context.roundId + '/' + state.phase + '/' + id,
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
    case 'victory':
      return { phase: state.phase }
    case 'handoff':
      return { phase: state.phase, previousGenie: state.previousGenie }
    case 'reveal':
      return { phase: state.phase, reveal: structuredClone(state.reveal) }
    case 'showdownReady':
    case 'ready':
      return { phase: state.phase, ready: new Set(ready) }
    case 'wish': {
      for (const offer of wishes.offers())
        prompt(
          offer.playerId,
          offer.cards.map((card) => displayWish(card)),
          offer.picks,
        )
      const ballots = rematchOptions(context, context.currentGame)
      if (ballots.length)
        for (const p of context.losers)
          prompt(
            p.id,
            ballots.map((b) => ({ name: b.label })),
          )
      decision = {
        phase: 'wish',
        ballots,
        prompts,
        iqChanges: new Map(state.iqChanges),
        summary: state.summary,
      }
      break
    }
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
      decision = { phase: 'partner', prompts, candidates, reveal: structuredClone(state.reveal) }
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
    case 'showdown':
    case 'playing':
      throw Error('Cannot checkpoint a running minigame')
    case 'wish':
      return {
        phase: 'wish',
        choices: drafts(stage.prompts),
        iqChanges: [...stage.iqChanges],
        summary: stage.summary,
      }
    case 'partner':
      return { phase: 'partner', choices: drafts(stage.prompts), reveal: stage.reveal }
    case 'handoff':
    case 'reveal':
      return stage
    case 'vote':
      return { phase: 'vote', choices: drafts(stage.prompts), ballots: stage.ballots }
    default:
      return { phase: stage.phase }
  }
}
