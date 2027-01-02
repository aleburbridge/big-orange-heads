import defaults from '../spec/big-orange-heads-options.json'
import { frame, phoneFrames } from '../src/arcade/geen/frame'
import { createMatch, hz } from '../src/arcade/geen/simulation'
import { canTake } from '../src/wishes'
import { wishes } from '../src/arcade/geen/wishes'
import { geenBot } from '../src/demo/geen'

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

export function match(seats: number, seed: number, twist: string, withWishes = false) {
  const picks = seeded(seed + 2)
  function pair(queen: boolean) {
    const pool = wishes(queen ? 'genie' : 'humans')
    const ids: string[] = []
    while (ids.length < 2) {
      const choices = pool.filter((wish) => canTake(wish, ids, seats - 1))
      ids.push(choices[Math.floor(picks() * choices.length)].id)
    }
    return ids
  }
  const players = Array.from({ length: seats }, (_, i) => ({
    name: 'Seat ' + i,
    id: String(i),
    iq: 100,
    wishIds: withWishes ? pair(i === seed % seats) : [],
    hasOrangeHead: false,
  }))
  return createMatch({
    players,
    genieId: String(seed % seats),
    random: seeded(seed + 1),
    twist,
    adjustIq() {},
    options: defaults,
  })
}

// Run the live rules through the same 20 Hz snapshots and phone inputs as the
// demo. Each seat reacts on its own clock, independent of gameplay randomness.
export function play(seats: number, seed: number, twist = 'classic', withWishes = false) {
  const random = seeded(seed)
  const game = match(seats, seed, twist, withWishes)
  const { state } = game
  const initial = phoneFrames(state, twist)
  const bots = state.players.map((p) => ({
    turn: geenBot(seeded(Math.floor(random() * 2 ** 32))),
    next: 12 + Math.floor(random() * 24),
    step: 0,
    view: initial(p),
  }))
  let jumps = 0,
    throws = 0,
    dashes = 0,
    kills = 0
  const down = new Set<string>()
  while (!state.winner && state.tick < 120 * hz) {
    const broadcast = state.tick % (hz / 20) === 0 ? phoneFrames(state, twist) : undefined
    for (const p of state.players) {
      const bot = bots[p.index]
      if (broadcast) bot.view = broadcast(p)
      else if (bot.view.epoch !== p.epoch) bot.view = frame(state, p, twist)
      if (state.tick < bot.next) continue
      bot.next = state.tick + 6 + Math.floor(random() * 5)
      const move = bot.turn(bot.view, bot.step++)
      if (!move) continue
      if (move.action === 'jump') jumps++
      if (move.action === 'dash') dashes++
      if (move.action === 'throw') throws++
      game.input(p.id, move)
    }
    game.step()
    for (const p of state.players) {
      if (p.out && !down.has(p.id)) {
        kills++
        down.add(p.id)
      } else if (!p.out) down.delete(p.id)
    }
  }
  return {
    winner: state.winner,
    seconds: state.tick / hz,
    score: state.score,
    goal: state.goal,
    jumps,
    throws,
    dashes,
    kills,
  }
}
