// Run manually with node tests/chess-playtest.mjs. Compare the same 100 seeds per configuration.
// Exercise the real Classic round and demo bots without drawing or advancing through the wish menu.
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const options = JSON.parse(readFileSync('spec/big-orange-heads-options.json', 'utf8'))
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
const random = Math.random
try {
  const { asyncChess, legal } = await vite.ssrLoadModule('/src/arcade/chess.ts')
  const { DemoBot } = await vite.ssrLoadModule('/src/demo/bots.ts')
  const node = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, append() {}, remove() {} })
  globalThis.document = { createElement: node }
  globalThis.cancelAnimationFrame = () => {}

  function simulate(seats, wish, seed) {
    let rng = seed
    Math.random = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
      return rng / 4294967296
    }
    const holder = wish === 'guard' ? 0 : 1 + (seed % (seats - 1))
    const players = Array.from({ length: seats }, (_, i) => ({
      id: String(i),
      name: 'Player ' + i,
      hasOrangeHead: false,
      iq: wish === 'reckless' && i === holder ? 30 : 100,
      wishIds: wish && i === holder ? [wish] : [],
    }))
    const bots = players.map((_, i) => new DemoBot(i))
    const states = []
    let now = 0,
      frame,
      winner,
      used = false
    globalThis.requestAnimationFrame = (callback) => {
      frame = callback
      return 1
    }
    const game = asyncChess.start({
      screen: node(),
      players,
      genieId: '0',
      roundNumber: 2,
      twist: 'classic',
      options,
      random: Math.random,
      now: () => now,
      adjustIq() {},
      send(id, state) {
        states[id] = state
        bots[id].receive('chess', state)
      },
      finish(side) {
        winner = side
      },
    })

    // Observe actual effects rather than counting possessions or ordinary last-rank promotions.
    function move(i, data) {
      const { from, to } = data
      const { board } = states[i]
      const pawn = board[from]?.piece === 'p',
        target = board[to]?.piece
      const waiting = states[holder].until > now
      const ordinary = legal(board, from, to)
      game.input(String(i), data)
      if (states[i].rejected) return
      const after = states[i].board
      if (wish === 'guard' && target === 'K' && !winner) used = true
      if (wish === 'alley' && i !== holder && waiting && !states[holder].until && !winner) used = true
      if (i !== holder) return
      if (['flat', 'reckless', 'trade'].includes(wish) && !ordinary) used = true
      if (!pawn || winner) return
      if (wish === 'mitosis' && target && after[from]) used = true
      if (
        ['theft', 'rook', 'queen', 'project'].includes(wish) &&
        after[to]?.piece !== 'p' &&
        to < board.length - 8
      )
        used = true
    }

    const view = { roundId: 'chess', game: 'asyncChess', phase: 'playing', roundStart: 0 }
    // The only time-driven change in chess is the timeout. The host also checks it on each move.
    while (!winner && now <= states[0].deadline + 50) {
      for (let i = 0; i < seats && !winner; i++)
        bots[i].tick(view, options, now, (packet) => move(i, packet.data))
      if (now >= states[0].deadline && !winner) frame()
      if (!winner) now += 50
    }
    game.stop()
    assert(winner)
    return { humanWin: winner === 'humans', used, now }
  }

  for (let seats = 3; seats <= 8; seats++) {
    // Check the opening at every room size. Sample individual wishes in small, medium and full rooms.
    const wishes = [3, 4, 8].includes(seats)
      ? [
          ...asyncChess
            .wishes('humans')
            .filter((w) => w.unique && (w.requires?.minHumans ?? 0) < seats)
            .map((w) => w.id),
          'guard',
        ]
      : []
    const results = []
    for (const wish of [undefined, ...wishes]) {
      const games = Array.from({ length: 100 }, (_, i) => simulate(seats, wish, i + 1))
      results.push({
        seats,
        wish: wish ?? 'baseline',
        humanWins: games.filter((g) => g.humanWin).length,
        under10s: games.filter((g) => g.now < 10000).length,
        roundsUsed: games.filter((g) => g.used).length,
        meanSeconds: (games.reduce((sum, g) => sum + g.now, 0) / games.length / 1000).toFixed(2),
      })
    }
    console.table(results)
  }
} finally {
  Math.random = random
  await vite.close()
}
