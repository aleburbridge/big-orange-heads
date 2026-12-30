import { expect, it } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, type GameState } from '../src/gameState'
import type { Snapshot } from '../src/messages'
import { Session } from '../src/session'
import type { Game, Round } from '../src/types'

const roster = ['red', 'green', 'blue', 'gold'].map((id) => ({ id, name: id }))
const wire = (data: GameState): GameState => JSON.parse(JSON.stringify(data))

// Keep generated decisions independent of the engine's draws and of restoration.
function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}
function run(initial: GameState, restore: boolean, seed?: number) {
  const input = generator(seed ?? 0)
  const draw = generator((seed ?? 0) + 1)
  const generate = seed !== undefined
  let wall = 0
  let draws = 0
  let current: Round | undefined
  const views = new Map<string, Snapshot>()
  const game: Game = {
    title: 'Test',
    instructions: 'Test',
    validate() {},
    controller: () => ({}),
    modifierOptions: () => [
      { id: 'flip', label: 'Flip' },
      { id: 'swap', label: 'Swap' },
    ],
    start(r) {
      current = r
      return {}
    },
  }
  const runtime = {
    games: { left: game, right: game },
    screen: { replaceChildren() {} } as unknown as HTMLElement,
    clock: () => wall,
    random: () => {
      draws++
      return generate ? draw() : ((draws * 41) % 101) / 101
    },
    send(id: string, p: import('../src/messages').HostPacket) {
      if (p.type === 'state') views.set(id, p)
    },
    changed() {},
  }
  let match = new Session(initial, runtime)
  match.start()
  const history: { saved: GameState; draws: number }[] = []
  function boundary() {
    const saved = wire(match.checkpoint())
    history.push({ saved, draws })
    if (!restore) return
    match.dispose()
    views.clear()
    wall += 900000
    match = new Session(saved, runtime)
    wall += 5000
    match.start()
  }
  function advance(ms: number) {
    wall += ms
    match.tick()
  }
  function expire() {
    const view = views.get('red')!
    advance(view.until - view.now)
  }
  function choose(id: string, confirm: boolean) {
    const prompt = views.get(id)!.prompt!
    const start = generate ? Math.floor(input() * prompt.items.length) : 0
    const slots = Array.from({ length: prompt.picks }, (_, n) => (n + start) % prompt.items.length)
    match.input(id, { type: 'choice', id: prompt.id, slots, confirm })
  }
  const phases = new Set<string>()
  for (let turns = 0; turns < 80; turns++) {
    boundary()
    const state = history.at(-1)!.saved
    phases.add(state.phase)
    if (state.set === 3) break
    switch (state.phase) {
      case 'ready':
        advance(generate ? Math.floor(input() * 8000) : 1200)
        if (generate && input() < 0.5) {
          match.connections(new Set(roster.slice(1).map((p) => p.id)))
          boundary()
          advance(13000)
          match.connections(new Set(roster.map((p) => p.id)))
        }
        for (const { id } of roster) {
          const view = views.get(id)!
          if (
            view.copyOffer &&
            view.player.stats.gold >= view.copyOffer.price &&
            (!generate || input() < 0.7)
          )
            match.input(id, {
              type: 'copy',
              id: view.copyOffer.id,
              wishId: view.wishes[generate ? Math.floor(input() * view.wishes.length) : 0].id,
            })
          match.input(id, { type: 'ready', roundId: view.roundId })
          if (id === 'red') boundary()
        }
        expect(current?.roundNumber).toBe(state.number)
        wall += generate ? Math.floor(input() * 20000) : 3500
        const genieWon = generate ? input() < 0.5 : state.number % 4 === 1
        current!.finish(genieWon ? 'genie' : 'humans', (adjust) => {
          for (const p of roster) adjust(p.id, 'iq', -2)
        })
        current = undefined
        break
      case 'partner':
      case 'wish':
      case 'vote':
      case 'relic': {
        const seats = state.choices.map(([id]) => id)
        if (generate) {
          advance(Math.floor(input() * (state.until - state.elapsed)))
          for (const id of seats) {
            if (input() < 0.25) continue
            choose(id, false)
            boundary()
            if (input() < 0.8) choose(id, true)
          }
          if (match.view().phase === state.phase) expire()
          break
        }
        choose(seats[0], false)
        boundary()
        if (seats.length > 1) {
          choose(seats[0], true)
          boundary()
        }
        // The deadline fills remaining choices from the supplied random stream.
        expire()
        break
      }
      default:
        expire()
    }
  }
  expect(history.at(-1)!.saved.set).toBe(3)
  phases.delete('partner') // Only dealt in runs that pick a partnership wish.
  expect(phases).toEqual(new Set(['spin', 'ready', 'wish', 'reveal', 'vote', 'relic', 'handoff']))
  match.dispose()
  return history
}

it('restored and uninterrupted play produce the same decisions, payouts and future draws over two sets', () => {
  const options = structuredClone(defaults)
  options.startingStats.gold = 1200
  options.popups.chancePerPlayerPercent = 100
  const initial = createGame(roster, options, { games: { left: {} as Game }, random: () => 0.33 })
  const uninterrupted = run(initial, false)
  const restarted = run(initial, true)
  expect(restarted.length).toBe(uninterrupted.length)
  for (const [index, checkpoint] of restarted.entries())
    expect(checkpoint, 'boundary ' + index).toEqual(uninterrupted[index])
})

it.each([1, 17, 83, 221, 705, 1073])(
  'matches uninterrupted play with generated decisions and reconnects (seed %i)',
  (seed) => {
    const options = structuredClone(defaults)
    options.startingStats.gold = 1500
    options.popups.chancePerPlayerPercent = 75
    const initial = createGame(roster, options, { games: { left: {} as Game }, random: generator(seed) })
    const expected = run(initial, false, seed)
    const actual = run(initial, true, seed)
    expect(actual).toHaveLength(expected.length)
    actual.forEach((state, i) => expect(state, 'boundary ' + i).toEqual(expected[i]))
  },
)
