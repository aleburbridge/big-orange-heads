import { assignFaces, visibleFace } from './human'
import { isReady, isShowdown } from './messages'
import type { Decision, GameState, Intermission, Position } from './gameState'
import { newReign, gameChoice, drawShowdown, genieousnessPerWin } from './gameState'
import type { Game, Random, Side } from './types'
import { sideOf, teammates } from './progressionRules'
import { brainFood, catalogFor, menu, offer } from './wishes'
import { fill, updateDraft } from './prompts'

type Dependencies = {
  id: string
  games: Record<string, Game>
  random: Random
  now: () => number
  stopRound: () => void
}
export const teamLoss = 'Humans lost'
type IqReasons = Map<string, Map<string, { points: number; count: number }>>
export type IqChanges = { gains: IqReasons; losses: IqReasons }
type Stage =
  Intermission | { phase: 'playing' | 'showdown'; started: number; before: number[]; changes: IqChanges }

export class Progression {
  readonly state: Position
  readonly ready: Set<string>
  private stage: Stage
  constructor(
    saved: GameState,
    private deps: Dependencies,
  ) {
    const { players, options, game, genie, number, reign, hearts, twist, until, winner, ready } = saved
    this.state = structuredClone({
      players,
      options,
      game,
      genie,
      number,
      reign,
      hearts,
      twist,
      until,
      winner,
    })
    assignFaces(this.players, this.genie)
    this.ready = new Set(ready)
    this.stage =
      'offers' in saved
        ? structuredClone({
            phase: saved.phase,
            offers: saved.offers,
            iqChanges: saved.iqChanges,
            summary: saved.summary,
          })
        : saved.phase === 'reveal'
          ? { phase: 'reveal', reveal: structuredClone(saved.reveal) }
          : { phase: saved.phase }
    this.keyPrompts()
  }
  get phase() {
    return this.stage.phase
  }
  get players() {
    return this.state.players
  }
  get options() {
    return this.state.options
  }
  get genie() {
    return this.state.genie
  }
  get until() {
    return this.state.until
  }
  get leader() {
    return this.players.find((p) => p.id === this.genie)
  }
  get currentGame() {
    return this.deps.games[this.state.game]
  }
  get roundId() {
    return [
      this.deps.id,
      this.state.reign,
      this.state.number,
      isShowdown(this.phase) ? 'showdown' : 'round',
    ].join('/')
  }
  get roundStart() {
    return 'started' in this.stage ? this.stage.started : 0
  }
  get offers() {
    return 'offers' in this.stage ? this.stage.offers : []
  }
  get summary() {
    return this.stage.phase === 'wish' ? (this.stage.summary ?? '') : ''
  }
  get reveal() {
    return this.stage.phase === 'reveal' ? this.stage.reveal : []
  }
  iqChange(id: string) {
    return this.stage.phase === 'wish' ? this.stage.iqChanges?.find(([pid]) => pid === id)?.[1] : undefined
  }
  checkpoint(disconnected: readonly string[]): GameState {
    if ('started' in this.stage) throw Error('Cannot checkpoint a running round')
    return structuredClone({
      ...this.state,
      ...this.stage,
      ready: [...this.ready],
      disconnected: [...disconnected],
      elapsed: this.deps.now(),
    })
  }
  private keyPrompts() {
    for (const o of this.offers)
      o.prompt.id = this.roundId + '/' + this.phase + '/' + o.playerId + (o.wishSlots ? '/partner' : '')
  }
  private enter(stage: Intermission, ms = 0) {
    this.stage = stage
    this.ready.clear()
    this.state.until = ms ? this.deps.now() + ms : 0
    this.keyPrompts()
  }
  private ask(stage: Decision) {
    this.enter(stage, this.options.choices.timeoutSeconds * 1000)
  }
  markReady(id: string) {
    if ((!isReady(this.phase) && !('started' in this.stage)) || this.ready.has(id)) return false
    this.ready.add(id)
    return true
  }
  disconnect(id: string) {
    this.ready.delete(id)
  }
  begin() {
    if (!isReady(this.phase) || this.ready.size !== this.players.length) return false
    const gainOrder = this.phase === 'ready' ? this.currentGame.gainOrder : undefined
    this.stage = {
      phase: this.phase === 'ready' ? 'playing' : 'showdown',
      started: this.deps.now(),
      before: this.players.map((p) => p.iq),
      changes: {
        gains: new Map(gainOrder?.map((reason) => [reason, new Map()])),
        losses: new Map(),
      },
    }
    return true
  }
  adjustIq(id: string, amount: number, reason = amount > 0 ? 'IQ earned' : 'IQ spent') {
    const p = this.players.find((p) => p.id === id)
    if (
      this.stage.phase !== 'playing' ||
      !p ||
      id === this.genie ||
      p.hasOrangeHead ||
      !Number.isSafeInteger(amount)
    )
      return
    const before = p.iq
    p.iq = Math.max(0, before + amount)
    const delta = p.iq - before
    if (!delta) return
    const reasons = delta > 0 ? this.stage.changes.gains : this.stage.changes.losses
    let seats = reasons.get(reason)
    if (!seats) {
      seats = new Map()
      reasons.set(reason, seats)
    }
    const change = seats.get(id) ?? { points: 0, count: 0 }
    change.points += delta
    change.count++
    seats.set(id, change)
  }
  finish(winner: Side, summary: string) {
    if (this.stage.phase !== 'playing') return
    const { before, changes } = this.stage,
      s = this.state,
      game = this.currentGame
    s.winner = winner
    this.deps.stopRound()
    if (winner === 'genie') {
      const genie = this.leader!
      genie.genieousness += genieousnessPerWin
      const cards = game.wishes('genie', s.twist)
      const loss = genie.wishIds.reduce(
        (n, id) => n + (cards.find((c) => c.id === id)?.extraIqLoss ?? 0),
        genie.genieousness,
      )
      for (const p of this.players) if (p.id !== this.genie) this.adjustIq(p.id, -loss, teamLoss)
    } else {
      for (const player of this.players) {
        if (player.id !== this.genie && player.genieousness)
          this.adjustIq(player.id, player.genieousness, 'Genieousness')
      }
      s.hearts--
    }
    if (s.hearts === 0) {
      s.game = drawShowdown(this.deps.random)
      s.twist = ''
      for (const p of this.players) {
        p.wishIds = []
        delete p.nakama
      }
      this.enter({ phase: 'showdownReady' })
      return
    }
    const offers = this.players.map((p) => {
      return offer(
        p,
        catalogFor(game, p, s.genie, s.twist, true),
        this.players.length - 1,
        sideOf(p.id, s.genie) === winner ? 3 : 5,
        this.deps.random,
        p.id !== s.genie && !p.iq && !p.hasOrangeHead,
      )
    })
    this.ask({
      phase: 'wish',
      offers,
      summary,
      iqChanges: this.players.map((p, i) => [p.id, p.iq - before[i]]),
    })
    return changes
  }
  finishShowdown(winner: string) {
    if (this.phase !== 'showdown' || winner === this.genie || !this.players.some((p) => p.id === winner))
      return false
    this.deps.stopRound()
    const fresh = newReign(this.players, winner, this.options)
    // The outgoing Genie takes the vacated portrait. Retain the winner's for the flip.
    const incoming = this.players.find((p) => p.id === winner)!
    fresh.players.forEach((p, i) => {
      p.face =
        p.id === this.genie ? incoming.face : p.id === winner ? visibleFace(incoming) : this.players[i].face
    })
    if (!this.genie) assignFaces(fresh.players, winner)
    Object.assign(this.state, fresh)
    this.state.reign++
    this.enter({ phase: 'handoff' }, 3600)
    return true
  }
  choose(id: string, promptId: unknown, slots: unknown, confirm: unknown) {
    const current = this.offers.find((o) => o.playerId === id)
    if (!current) return false
    const { prompt } = current
    if (
      !prompt ||
      prompt.id !== promptId ||
      typeof confirm !== 'boolean' ||
      !updateDraft(prompt, slots, confirm)
    )
      return false
    if (
      this.phase === 'wish' &&
      confirm &&
      !current.wishSlots &&
      prompt.draft.some((i) => current.ids[i] === 'nakama')
    ) {
      current.wishSlots = prompt.draft
      current.prompt = menu(
        id,
        teammates(this.players, this.genie, id).map((p) => ({
          id: p.id,
          name: p.name,
          text: 'Share reloads',
        })),
      ).prompt
      current.prompt.title = 'My Nakama'
      this.keyPrompts()
    }
    if (
      this.phase === 'wish' &&
      this.players.every(
        (p) =>
          p.id === this.genie ||
          p.hasOrangeHead ||
          (!p.iq && this.offers.find((o) => o.playerId === p.id)?.prompt.locked),
      )
    ) {
      for (const p of this.players) if (p.id !== this.genie) p.hasOrangeHead = true
      this.enter({ phase: 'victory' })
    } else if (this.offers.every((o) => o.prompt.locked)) this.resolve()
    return true
  }
  private resolve() {
    const s = this.state
    const first = this.offers[0]
    const choice = first.ids[first.prompt.draft[0]]
    if (this.phase === 'game') {
      s.game = choice
      this.ask({
        phase: 'twist',
        offers: [menu(this.genie, this.currentGame.twists)],
      })
    } else if (this.phase === 'twist') {
      s.twist = choice
      this.enter({ phase: 'ready' })
    } else {
      const reveal = this.offers.map(({ playerId, ids, prompt, wishSlots }) => {
        const p = this.players.find((p) => p.id === playerId)!
        const catalog = catalogFor(this.currentGame, p, this.genie, s.twist)
        const cards = (wishSlots ?? prompt.draft).map((slot) => {
          const id = ids[slot]
          if (id === 'head') {
            p.hasOrangeHead = true
            return { name: 'BIG ORANGE HEAD!!!', rarity: 'head' as const }
          }
          if (id === 'nakama') {
            const others = teammates(this.players, this.genie, playerId)
            // The timer may have filled the original wish without a partner prompt.
            const slot = wishSlots ? prompt.draft[0] : Math.floor(this.deps.random() * others.length)
            p.nakama = others[slot].id
          }
          if (id === brainFood.id) p.iq += 10
          p.wishIds.push(id)
          const { name, rarity } = catalog.find((w) => w.id === id)!
          return { name, rarity }
        })
        return { name: p.name, cards }
      })
      if (this.players.every((p) => p.id === this.genie || p.hasOrangeHead)) this.enter({ phase: 'victory' })
      else this.enter({ phase: 'reveal', reveal }, 3500)
    }
  }
  tick() {
    if (!this.until || this.deps.now() < this.until) return false
    if (this.phase === 'reveal') {
      this.state.number++
      this.enter({ phase: 'ready' })
    } else if (this.phase === 'handoff') {
      this.ask(gameChoice(this.genie, this.deps.games))
    } else {
      for (const { prompt } of this.offers) if (!prompt.locked) fill(prompt, this.deps.random)
      this.resolve()
    }
    return true
  }
}
