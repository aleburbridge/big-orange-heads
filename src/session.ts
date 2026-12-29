import type { Delivery, Game, Options, Player, Random, Side } from './types'
import { chooseGenie, createBus, createWishes, createPlayer, displayWish, type WishOffer } from './wishes'
import { createBonuses } from './extras'
import type { Bonuses, Relic } from './bonus'
import type { Phase, Snapshot, HostPacket } from './messages'
import { record } from './messages'
import { drawVote, fill, relicOffer, updateDraft, type Choice, type Prompt } from './prompts'

type Dependencies = {
  screen: HTMLElement
  games: Record<string, Game>
  send: (id: string, message: HostPacket, delivery?: Delivery) => void
  changed: () => void
  clock?: () => number
  random?: Random
}

const ids = (players: Player[]) => players.map((p) => p.id)
let serial = 0

// The browser owns one session. All deadlines use this pausable clock.
// Transitions are synchronous, so a retry never finds a half-settled offer.
export class Session {
  readonly id = 'game-' + ++serial
  readonly players: Player[]
  readonly bus = createBus()
  readonly wishes: ReturnType<typeof createWishes>
  readonly bonus: Bonuses
  readonly random: Random
  readonly options: Options
  readonly io: Dependencies
  private readonly clock: () => number
  private origin: number
  private freeze?: number
  private disposed = false
  private current?: ReturnType<Game['start']>
  private ballots: { id: string; label: string }[] = []
  private offers = new Map<string, WishOffer>()
  private iqChanges = new Map<string, number>()
  private copiesBought = new Map<string, number>()
  private rewards = new Map<string, Relic[]>()
  private winners: Player[] = []
  private losers: Player[] = []
  private disconnected = new Set<string>()
  ready = new Set<string>()
  prompts = new Map<string, Prompt>()
  reveal: { name: string; cards: string[] }[] = []
  genie: string
  number = 1
  set = 1
  genieWins = 0
  humanWins = 0
  phase: Phase = 'spin'
  until = 0
  roundStart = 0
  game = ''
  winner?: Side
  modifier?: Snapshot['modifier']
  summary = ''
  previousGenie = ''
  constructor(roster: { name: string; id: string }[], options: Options, io: Dependencies) {
    if (roster.length < 2 || roster.length > 8 || new Set(roster.map((p) => p.id)).size !== roster.length)
      throw Error('Need 2–8 different players')
    this.io = io
    // The lobby may reload the settings, but never into a running session.
    this.options = structuredClone(options)
    this.clock = io.clock ?? (() => performance.now())
    this.random = io.random ?? Math.random
    this.origin = this.clock()
    this.players = roster.map((p) => createPlayer(p.id, p.name, this.options.startingStats))
    this.genie = this.pick(this.players).id
    this.wishes = createWishes(this.options, this.players, this.bus, this.random)
    this.bonus = createBonuses({
      players: this.players,
      options: this.options,
      random: this.random,
      emit: this.bus.emit,
      now: this.now,
    })
    this.spin()
  }
  start() {
    this.players.forEach((p) => this.init(p.id))
    this.bonus.tick(false)
    this.publish()
  }
  private init(id: string) {
    this.io.send(id, { type: 'init', session: this.id, options: this.options })
  }
  get roundId() {
    return this.id + '/' + this.number
  }
  get paused() {
    return this.freeze !== undefined
  }
  get leader() {
    return this.players.find((p) => p.id === this.genie)!
  }
  get losingSide(): Side {
    return this.winner === 'humans' ? 'genie' : 'humans'
  }
  get waiting() {
    return this.players.filter(
      (p) => this.disconnected.has(p.id) || (this.phase === 'playing' && !this.ready.has(p.id)),
    )
  }
  now = () => (this.freeze ?? this.clock()) - this.origin
  private pick<T>(values: T[]) {
    return values[Math.floor(this.random() * values.length)]
  }
  private stage(phase: Phase, ms = 0) {
    this.phase = phase
    this.until = ms ? this.now() + ms : 0
    this.prompts.clear()
  }
  private spin() {
    this.game = this.pick(Object.keys(this.io.games))
    this.modifier = undefined
    this.stage('spin', this.options.wheel.spinSeconds * 1000)
  }
  private promptFor(p: Player, items: Choice[], picks = 1) {
    this.prompts.set(p.id, {
      id: this.roundId + '/' + this.phase + '/' + p.id,
      items,
      picks,
      draft: [],
      locked: false,
    })
  }
  // An offer is bound to the seat, round and number already bought. A
  // retransmission can never pay for another copy, even with a higher cap.
  private copyOffer(player: Player): Snapshot['copyOffer'] {
    const { wishCopyPriceGold: price, wishCopiesPerRound: limit } = this.options.balance
    const bought = this.copiesBought.get(player.id) ?? 0
    if (this.phase !== 'ready' || this.ready.has(player.id) || bought >= limit || !player.wishIds.length)
      return
    return { id: this.roundId + '/copy/' + player.id + '/' + bought, price, remaining: limit - bought }
  }
  private prepare() {
    this.ready.clear()
    this.copiesBought.clear()
    this.stage('ready')
  }
  private begin() {
    if (this.phase !== 'ready' || this.paused || this.ready.size !== this.players.length) return
    this.stage('playing')
    this.roundStart = this.now()
    this.summary = ''
    this.bonus.tick(true)
    this.publish() // Controllers see start before any initial, reliable private updates.
    const roundId = this.roundId
    const started = this.roundStart
    const open = () => !this.disposed && this.phase === 'playing' && roundId === this.roundId
    let accepting = false
    const running = this.io.games[this.game].start({
      screen: this.io.screen,
      options: this.options,
      roundNumber: this.number,
      now: () => Math.max(0, this.now() - started),
      random: this.random,
      players: this.players,
      genieId: this.genie,
      modifier: this.modifier,
      emit: (name, data) => {
        if ((open() || accepting) && !this.paused) this.bus.emit(name, data)
      },
      result: (text) => {
        if (open() && !this.paused) this.summary = text
      },
      send: (to, data, delivery) => {
        if (open()) this.io.send(to, { type: 'control', roundId, data }, delivery)
      },
      finish: (winner, accepted) => {
        if (!open() || this.paused || (winner !== 'genie' && winner !== 'humans')) return
        this.winner = winner
        this.winners = this.players.filter((p) => (p.id === this.genie) === (winner === 'genie'))
        this.losers = this.players.filter((p) => !this.winners.includes(p))
        this.stage('wish', this.options.choices.timeoutSeconds * 1000)
        // Only this synchronous effect window may publish facts after closure.
        const startIQ = this.players.map((player) => player.stats.iq)
        accepting = true
        try {
          accepted?.()
        } finally {
          accepting = false
        }
        if (this.victory()) {
          this.publish()
          return
        }
        this.players.forEach((player, i) => this.iqChanges.set(player.id, player.stats.iq - startIQ[i]))
        this.bus.emit('round.ended', { winners: ids(this.winners), losers: ids(this.losers) })
        this.bonus.roundEnded(ids(this.losers))
        this.stopGame()
        this.offers.clear()
        for (const player of this.winners) {
          const offer = this.wishes.offer(player, winner)
          this.offers.set(player.id, offer)
          this.promptFor(
            player,
            offer.cards.map((card) => displayWish(card)),
            offer.picks,
          )
        }
        this.bonus.tick(false)
        this.publish()
      },
    })
    if (open()) this.current = running
    else {
      running.stop?.()
      this.io.screen.replaceChildren()
    }
  }
  private stopGame() {
    this.current?.stop?.()
    this.current = undefined
    this.io.screen.replaceChildren()
  }
  private victory = () => {
    if (!this.players.every((p) => p.id === this.genie || p.hasOrangeHead)) return false
    this.stage('victory')
    this.stopGame()
    this.wishes.dispose()
    this.bonus.dispose()
    return true
  }
  private resolveWishes() {
    this.reveal = this.winners.map((p) => ({
      name: p.name,
      cards: this.prompts.get(p.id)!.draft.map((n) => this.offers.get(p.id)!.cards[n].name),
    }))
    for (const p of this.winners) {
      const slots = this.prompts.get(p.id)!.draft
      this.wishes.resolve(this.offers.get(p.id)!, slots, this.victory)
      if (this.phase === 'victory') return
    }
    this.offers.clear()
    this.stage('reveal', 3500)
  }
  private vote() {
    this.ballots = [...(this.io.games[this.game].modifierOptions?.(this.losingSide) ?? [])]
    if (!this.ballots.length) {
      this.score()
      return
    }
    this.stage('vote', this.options.choices.timeoutSeconds * 1000)
    for (const p of this.losers)
      this.promptFor(
        p,
        this.ballots.map((option) => ({ name: option.label })),
      )
  }
  private resolveVotes() {
    const votesByPlayer: Record<string, string> = Object.fromEntries(
      this.losers.map((p) => [p.id, this.ballots[this.prompts.get(p.id)!.draft[0]].id]),
    )
    const selectedId =
      this.losingSide === 'genie' ? votesByPlayer[this.genie] : drawVote(votesByPlayer, this.random)
    this.modifier = { ...this.ballots.find((item) => item.id === selectedId)!, side: this.losingSide }
    this.bus.emit('modifier.drawn', { selectedId, votesByPlayer })
    this.score()
  }
  private score() {
    if (this.winner === 'genie') this.genieWins++
    else this.humanWins++
    const score = { genieWins: this.genieWins, humanWins: this.humanWins }
    this.bus.emit('set.scored', score)
    this.number++
    if (Math.max(this.genieWins, this.humanWins) < 3) {
      this.prepare()
      return
    }
    this.bus.emit('set.ended', { ...score, losers: ids(this.losers) })
    this.stage('relic', this.options.choices.timeoutSeconds * 1000)
    this.rewards.clear()
    for (const p of this.winners) {
      const available = relicOffer(p, this.bonus.relics, this.options.choices.relicOfferSize, this.random)
      if (!available.length) continue
      this.rewards.set(p.id, available)
      this.promptFor(p, available)
    }
    if (!this.prompts.size) this.succession()
  }
  private succession() {
    for (const [id, prompt] of this.prompts) {
      const relic = this.rewards.get(id)![prompt.draft[0]]
      const player = this.players.find((p) => p.id === id)!
      if (!player.relicIds.includes(relic.id)) this.bonus.acquire(player, relic.id)
    }
    // Apply any boost expirations between the last tick and the final vote.
    this.bonus.tick(false)
    this.previousGenie = this.genie
    this.genie = chooseGenie(this.players, this.random)
    this.leader.hasOrangeHead = false
    if (this.victory()) return
    if (this.previousGenie !== this.genie)
      this.bus.emit('genie.changed', { previousId: this.previousGenie, nextId: this.genie })
    this.bonus.nextGenie(this.genie)
    this.stage('handoff', 3600)
  }
  private resolve() {
    if (this.phase === 'wish') this.resolveWishes()
    else if (this.phase === 'vote') this.resolveVotes()
    else if (this.phase === 'relic') this.succession()
  }
  tick() {
    if (this.disposed || this.paused || this.phase === 'victory') return
    if (this.victory()) {
      this.publish()
      return
    }
    const changed = this.bonus.tick(this.phase === 'playing')
    if (!this.until || this.now() < this.until) {
      if (changed) this.publish()
      return
    }
    if (this.phase === 'spin') {
      if (this.winner) this.vote()
      else this.prepare()
    } else if (this.phase === 'reveal') this.spin()
    else if (this.phase === 'handoff') {
      this.set++
      this.genieWins = this.humanWins = 0
      this.prepare()
    } else {
      this.prompts.forEach((prompt) => {
        if (!prompt.locked) fill(prompt, this.random)
      })
      this.resolve()
    }
    this.publish()
  }
  private syncPause() {
    const waiting = this.waiting.length > 0
    if (waiting === this.paused) return
    if (waiting) this.freeze = this.clock()
    else {
      this.origin += this.clock() - this.freeze!
      this.freeze = undefined
    }
    this.current?.paused?.(waiting)
  }
  connections(connected: Set<string>) {
    if (this.disposed) return
    let change = false
    for (const p of this.players) {
      if (this.disconnected.has(p.id) && connected.has(p.id)) {
        this.disconnected.delete(p.id)
        this.init(p.id)
        change = true
      } else if (!this.disconnected.has(p.id) && !connected.has(p.id)) {
        this.disconnected.add(p.id)
        this.ready.delete(p.id)
        change = true
      }
    }
    if (!change) return
    if (this.phase !== 'victory') this.syncPause()
    this.publish()
  }
  input(id: string, msg: unknown) {
    if (this.disposed || this.phase === 'victory' || !record(msg) || this.disconnected.has(id)) return
    const p = this.players.find((p) => p.id === id)
    if (!p) return
    if (
      msg.type === 'ready' &&
      msg.roundId === this.roundId &&
      (this.phase === 'ready' || this.phase === 'playing') &&
      !this.ready.has(id)
    ) {
      this.ready.add(id)
      // Rejoining reopens controller setup, never a shop already closed by Ready.
      if (this.phase === 'ready') this.copiesBought.set(id, this.options.balance.wishCopiesPerRound)
      if (this.phase === 'playing') this.current?.reconnect?.(id)
      this.syncPause()
      if (this.phase === 'ready' && this.ready.size === this.players.length) this.begin()
      else this.publish()
      return
    }
    if (this.paused) return
    if (this.until && this.now() >= this.until) this.tick()
    if (msg.type === 'copy') {
      const offer = this.copyOffer(p)
      if (
        !offer ||
        msg.id !== offer.id ||
        typeof msg.wishId !== 'string' ||
        !p.wishIds.includes(msg.wishId) ||
        p.stats.gold < offer.price
      )
        return
      // An extra owned copy shares its listener and progress. No deck draw,
      // insertion or wish.chosen event happens on a purchase.
      this.wishes.grant(p, msg.wishId)
      p.stats.gold -= offer.price
      this.copiesBought.set(id, (this.copiesBought.get(id) ?? 0) + 1)
      this.publish()
    } else if (msg.type === 'control' && this.phase === 'playing' && msg.roundId === this.roundId) {
      this.current?.input?.(id, msg.data)
    } else if (msg.type === 'choice') {
      const prompt = this.prompts.get(id)
      if (
        !prompt ||
        msg.id !== prompt.id ||
        typeof msg.confirm !== 'boolean' ||
        !updateDraft(prompt, msg.slots, msg.confirm)
      )
        return
      if ([...this.prompts.values()].every((p) => p.locked)) this.resolve()
      this.publish()
    } else if (msg.type === 'bonus' && msg.session === this.id && !this.ended()) {
      this.bonus.input(p, msg.data)
      this.publish()
    }
  }
  private ended() {
    return this.phase === 'victory' || this.disposed
  }
  private publish() {
    if (this.disposed) return
    for (const player of this.players) {
      if (this.disconnected.has(player.id)) continue
      this.io.send(player.id, {
        type: 'state',
        session: this.id,
        phase: this.phase,
        roundId: this.roundId,
        number: this.number,
        game: this.phase === 'spin' ? '' : this.game,
        modifier: this.modifier,
        genie: this.genie,
        genieName: this.leader.name,
        winner: this.winner,
        iqChange: this.phase === 'wish' ? this.iqChanges.get(player.id) : undefined,
        player,
        wishes: [...new Set(player.wishIds)].map((id) => ({
          id,
          ...displayWish(this.wishes.describe(id), player.hasOrangeHead),
        })),
        copyOffer: this.copyOffer(player),
        relics: this.bonus.relics.filter((r) => player.relicIds.includes(r.id)),
        prompt: this.prompts.get(player.id),
        bonus: this.ended() ? undefined : this.bonus.view(player),
        now: this.now(),
        until: this.until,
        roundStart: this.roundStart,
        paused: this.paused,
        ready: this.ready.has(player.id),
      })
    }
    this.io.changed()
  }
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stopGame()
    if (this.phase !== 'victory') {
      this.bonus.dispose()
      this.wishes.dispose()
    }
    this.prompts.clear()
    this.offers.clear()
    this.rewards.clear()
  }
}
