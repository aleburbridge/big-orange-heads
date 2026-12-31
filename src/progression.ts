import { isShowdown, isReady } from './messages'
import type { ShowdownResult } from './showdown/types'
import {
  showdownThreshold,
  winsRequired,
  canReceiveRelic,
  isVictory,
  losingSide,
  setWinner,
  sideOf,
} from './progressionRules'
import type { GameState, Intermission } from './gameState'
import type { Game, Player, Options, Random, Side } from './types'
import type { Relic } from './bonus'
import { createBus } from './events'
import { createWishes } from './wishes'
import { createBonuses } from './extras/host'
import { wishReward, type ProgressReward } from './wishes/catalog'
import { adjustStat, restorePlayer } from './players'
import { drawVote, fill, relicOffer, updateDraft, type Prompt } from './prompts'
import { enterPhase, savePhase, type Decision, type Stage } from './phases'

type Dependencies = {
  id: string
  games: Record<string, Game>
  random: Random
  now: () => number
  stopRound: () => void
}

const ids = (players: Player[]) => players.map((p) => p.id)
const noPrompts: ReadonlyMap<string, Prompt> = new Map()
const noSeats: ReadonlySet<string> = new Set()

// Owns the sequence of play. No transport, browser clocks or controller lifecycle.
export class Progression {
  readonly bus = createBus()
  readonly wishes: ReturnType<typeof createWishes>
  readonly bonus: ReturnType<typeof createBonuses>
  readonly options: Options
  readonly players: Player[]
  private stage: Stage
  private frozenAt = 0
  until: number
  game: string
  number: number
  set: number
  genie: string
  previousGenie: string
  genieousness: number
  humanity: number
  private stopRewards: () => void
  genieWins: number
  humanWins: number
  winner?: Side
  modifier?: GameState['modifier']
  summary: string
  reveal: GameState['reveal']

  constructor(
    saved: GameState,
    private deps: Dependencies,
  ) {
    this.options = structuredClone(saved.options)
    this.players = saved.players.map(restorePlayer)
    this.genie = saved.genie
    this.previousGenie = saved.previousGenie
    this.genieousness = saved.genieousness
    this.humanity = saved.humanity
    this.stopRewards = this.bus.on<ProgressReward>('wish.progress', ({ playerId, copies }) => {
      if (playerId === this.genie) this.humanity += wishReward.humanity * copies
      else this.genieousness += wishReward.genieousness * copies
    })
    this.genieWins = saved.genieWins
    this.humanWins = saved.humanWins
    this.number = saved.number
    this.set = saved.set
    this.game = saved.game
    this.until = saved.until
    this.summary = saved.summary
    this.winner = saved.winner
    this.modifier = structuredClone(saved.modifier)
    this.reveal = structuredClone(saved.reveal)
    this.wishes = createWishes(this.options, this.players, this.bus, deps.random, saved.wishes)
    this.bonus = createBonuses(
      {
        players: this.players,
        genie: () => this.genie,
        options: this.options,
        random: deps.random,
        now: deps.now,
        emit: this.bus.emit,
      },
      saved.bonuses,
    )
    this.stage = enterPhase(this, saved, saved.ready)
    if (saved.phase === 'showdownReady') this.frozenAt = saved.elapsed
    if (saved.phase === 'victory') this.dispose()
  }

  checkpoint(disconnected: readonly string[]): GameState {
    const elapsed = this.deps.now()
    return {
      ...structuredClone(savePhase(this.stage)),
      options: structuredClone(this.options),
      players: this.players.map((p) => p.checkpoint()),
      wishes: this.wishes.checkpoint(),
      bonuses: this.bonus.checkpoint(isShowdown(this.phase) ? elapsed - this.frozenAt : 0),
      elapsed,
      until: this.until,
      disconnected: [...disconnected],
      ready: [...this.ready],
      game: this.game,
      number: this.number,
      set: this.set,
      genie: this.genie,
      previousGenie: this.previousGenie,
      genieousness: this.genieousness,
      humanity: this.humanity,
      genieWins: this.genieWins,
      humanWins: this.humanWins,
      winner: this.winner,
      modifier: this.modifier && { ...this.modifier },
      summary: this.summary,
      reveal: structuredClone(this.reveal),
    }
  }
  get phase() {
    return this.stage.phase
  }
  get roundId() {
    return this.deps.id + '/' + this.number + (isShowdown(this.stage?.phase) ? '/showdown' : '')
  }
  get roundStart() {
    return 'started' in this.stage ? this.stage.started : 0
  }
  get leader() {
    return this.players.find((p) => p.id === this.genie)!
  }
  get losingSide(): Side {
    return losingSide(this.winner)
  }
  private get winners() {
    return this.players.filter((p) => sideOf(p.id, this.genie) === this.winner)
  }
  get losers() {
    return this.players.filter((p) => sideOf(p.id, this.genie) === this.losingSide)
  }
  get ready() {
    return 'ready' in this.stage ? this.stage.ready : noSeats
  }
  get prompts() {
    return 'prompts' in this.stage ? this.stage.prompts : noPrompts
  }
  iqChange(id: string) {
    return this.stage.phase === 'wish' ? this.stage.iqChanges.get(id) : undefined
  }
  private enter(state: Intermission, ms = 0) {
    this.until = ms ? this.deps.now() + ms : 0
    this.stage = enterPhase(this, state)
  }
  private decision(state: Extract<Intermission, { choices: unknown }>) {
    this.enter(state, this.options.choices.timeoutSeconds * 1000)
  }
  private prepare() {
    this.enter({ phase: 'ready' })
  }
  markReady(id: string) {
    if (!('ready' in this.stage) || this.stage.ready.has(id)) return false
    this.stage.ready.add(id)
    return true
  }
  disconnect(id: string) {
    if ('ready' in this.stage) this.stage.ready.delete(id)
  }

  begin() {
    if (!isReady(this.stage.phase) || this.ready.size !== this.players.length) return false
    this.stage = {
      phase: this.phase === 'showdownReady' ? 'showdown' : 'playing',
      started: this.deps.now(),
      ready: new Set(this.ready),
    }
    this.summary = ''
    if (this.phase === 'playing') this.bonus.tick(true)
    return true
  }
  finish(winner: Side, apply: () => void) {
    this.modifier = undefined
    this.winner = winner
    const before = this.players.map((p) => p.stats.iq)
    apply()
    if (this.victory()) return
    const iqChanges = this.players.map((p, i): [string, number] => [p.id, p.stats.iq - before[i]])
    this.bus.emit('round.ended', { winners: ids(this.winners), losers: ids(this.losers) })
    this.bonus.roundEnded(ids(this.losers))
    this.deps.stopRound()
    for (const p of this.winners) this.wishes.offer(p, winner)
    this.decision({ phase: 'wish', choices: [], iqChanges })
    this.bonus.tick(false)
  }

  private victory = () => {
    if (!isVictory(this.players, this.genie)) return false
    this.enter({ phase: 'victory' })
    this.deps.stopRound()
    this.dispose()
    return true
  }
  private resolve(decision: Decision) {
    switch (decision.phase) {
      case 'wish': {
        const picks = this.winners.map((p) => ({
          player: p,
          offer: this.wishes.pending(p.id)!,
          slots: decision.prompts.get(p.id)!.draft,
        }))
        this.reveal = picks.map(({ player, offer, slots }) => ({
          name: player.name,
          cards: slots.map((i) => offer.cards[i].name),
        }))
        for (const { offer, slots } of picks) {
          this.wishes.resolve(offer, slots, this.victory)
          if (this.phase === 'victory') return
        }
        if (this.wishes.partnerChoices().length) {
          this.decision({ phase: 'partner', choices: [] })
          return
        }
        break
      }
      case 'partner':
        for (const [id, p] of decision.prompts)
          this.wishes.choosePartner(id, decision.candidates.get(id)![p.draft[0]])
        break
      case 'vote': {
        const { ballots, prompts } = decision
        const votesByPlayer: Record<string, string> = Object.fromEntries(
          Array.from(prompts, ([id, p]) => [id, ballots[p.draft[0]].id]),
        )
        const selectedId =
          this.losingSide === 'genie' ? votesByPlayer[this.genie] : drawVote(votesByPlayer, this.deps.random)
        this.modifier = { ...ballots.find((b) => b.id === selectedId)!, side: this.losingSide }
        this.bus.emit('modifier.drawn', { selectedId, votesByPlayer })
        this.prepare()
        return
      }
      case 'relic':
        for (const [id, prompt] of decision.prompts) {
          const relic = decision.rewards.get(id)![prompt.draft[0]]
          this.bonus.acquire(
            this.players.find((p) => p.id === id)!,
            relic.id,
          )
        }
        this.succession()
        return
    }
    this.enter({ phase: 'reveal' }, 3500)
  }
  private score() {
    if (this.winner === 'genie') this.genieWins++
    else this.humanWins++
    const score = { genieWins: this.genieWins, humanWins: this.humanWins }
    this.bus.emit('set.scored', score)
    this.number++
    const game = this.deps.games[this.game]
    if (!setWinner(this, game)) {
      const ballots = [...(game.modifierOptions?.(this.losingSide) ?? [])]
      if (ballots.length) this.decision({ phase: 'vote', choices: [], ballots })
      else this.prepare()
      return
    }
    if (this.winner === 'humans') this.genieousness += 25
    else this.humanity += 3
    this.bus.emit('set.ended', { ...score, losers: ids(this.losers) })
    if (winsRequired(game) === 1) return this.succession()
    const rewards: [string, Relic[]][] = []
    for (const p of this.winners) {
      if (!canReceiveRelic(p, this.options)) continue
      const offers = relicOffer(p, this.bonus.relics, this.options.choices.relicOfferSize, this.deps.random)
      if (offers.length) rewards.push([p.id, offers])
    }
    if (rewards.length) this.decision({ phase: 'relic', choices: [], rewards })
    else this.succession()
  }
  get target() {
    return winsRequired(this.deps.games[this.game])
  }
  private spin() {
    this.set++
    this.genieWins = this.humanWins = 0
    this.winner = undefined
    const wheel = Object.keys(this.deps.games)
    this.game = wheel[Math.floor(this.deps.random() * wheel.length)]
    this.enter({ phase: 'spin' }, this.options.wheel.spinSeconds * 1000)
  }
  private succession() {
    if (this.genieousness < showdownThreshold) return this.spin()
    this.bonus.tick(false)
    this.frozenAt = this.deps.now()
    this.enter({ phase: 'showdownReady' })
  }
  finishShowdown({ winner, prizes }: ShowdownResult) {
    if (this.phase !== 'showdown' || winner === this.genie || !this.players.some((p) => p.id === winner))
      return false
    this.deps.stopRound()
    this.bonus.resumeTasks(this.deps.now() - this.frozenAt)
    for (const { stat, amount } of prizes) adjustStat(this.leader, this.bus.emit, stat, amount)
    this.bonus.nextGenie(winner)
    this.previousGenie = this.genie
    this.genie = winner
    this.leader.hasOrangeHead = false
    this.genieousness = this.humanity = 0
    this.bus.emit('genie.changed', { previousId: this.previousGenie, nextId: winner })
    this.enter({ phase: 'handoff' }, 3600)
    return true
  }
  choose(id: string, promptId: unknown, slots: unknown, confirm: unknown) {
    if (!('prompts' in this.stage)) return false
    const prompt = this.stage.prompts.get(id)
    if (
      !prompt ||
      prompt.id !== promptId ||
      typeof confirm !== 'boolean' ||
      !updateDraft(prompt, slots, confirm)
    )
      return false
    if ([...this.stage.prompts.values()].every((p) => p.locked)) this.resolve(this.stage)
    return true
  }
  tick() {
    if (this.phase === 'victory' || isShowdown(this.phase)) return false
    if (this.victory()) return true
    const changed = this.bonus.tick(this.phase === 'playing')
    if (!this.until || this.deps.now() < this.until) return changed
    const { random } = this.deps
    switch (this.stage.phase) {
      case 'spin':
        this.prepare()
        break
      case 'reveal':
        this.score()
        break
      case 'handoff':
        this.spin()
        break
      case 'wish':
      case 'partner':
      case 'vote':
      case 'relic':
        for (const p of this.stage.prompts.values()) if (!p.locked) fill(p, random)
        this.resolve(this.stage)
    }
    return true
  }
  dispose() {
    this.stopRewards()
    this.wishes.dispose()
    this.bonus.dispose()
    if ('prompts' in this.stage) this.stage.prompts.clear()
  }
}
