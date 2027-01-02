// Run manually with node tests/chess-playtest.mjs. Compare the same 100 seeds per configuration.
// Exercise the real Classic round and demo bots without drawing or advancing through the wish menu.
import { createServer } from 'vite'
import { modelGeometry } from '../scripts/genie-geometry.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const options = JSON.parse(readFileSync('spec/big-orange-heads-options.json', 'utf8'))
const vite = await createServer({
  configFile: false,
  plugins: [modelGeometry()],
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
const random = Math.random
try {
  const { asyncChess, legal } = await vite.ssrLoadModule('/src/arcade/chess.ts')
  const { canTake } = await vite.ssrLoadModule('/src/wishes/index.ts')
  const { DemoBot } = await vite.ssrLoadModule('/src/demo/bots.ts')
  const node = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, append() {}, remove() {} })
  globalThis.document = { createElement: node }
  globalThis.cancelAnimationFrame = () => {}

  function simulate(seats, picks, seed) {
    const wish = picks.at(-1)
    let rng = seed
    Math.random = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
      return rng / 4294967296
    }
    const holder = wish === 'guard' || wish === 'army' ? 0 : 1 + (seed % (seats - 1))
    const players = Array.from({ length: seats }, (_, i) => ({
      id: String(i),
      name: 'Player ' + i,
      hasOrangeHead: false,
      iq: wish === 'reckless' && i === holder ? 30 : 100,
      wishIds: i === holder ? picks : [],
    }))
    const bots = players.map((_, i) => new DemoBot(i))
    const states = []
    const created = new Set()
    let followUp = false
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

    if (wish === 'army') used = states[0].board.filter((s) => s?.piece === 'P').length === 16

    // Observe actual effects rather than counting possessions or ordinary last-rank promotions.
    function move(i, data) {
      const { from, to } = data
      const { board } = states[i]
      const unit = board[from]
      const pawn = unit?.piece === 'p',
        target = board[to]?.piece
      const waiting = states[holder].until > now
      const ordinary = legal(board, from, to)
      game.input(String(i), data)
      if (states[i].rejected) return
      const after = states[i].board
      if (wish === 'guard' && target === 'K' && !winner) used = true
      if (wish === 'alley' && i !== holder && waiting && !states[holder].until && !winner) used = true
      // Count a later ordinary move by anyone with the new piece or the one brought forward.
      if (!data.trade && created.has(unit)) followUp = true
      if (i !== holder) return
      if (wish === 'orders' && states[i].last.length === 4) {
        used = true
        created.add(after[states[i].last[3]])
      }
      if (data.trade) created.add(after[to])
      if (['flat', 'reckless', 'trade'].includes(wish) && !ordinary) used = true
      if (!pawn || winner) return
      if (wish === 'mitosis' && target && after[from]) {
        used = true
        created.add(after[from])
      }
      if (
        ['theft', 'rook', 'queen', 'project'].includes(wish) &&
        after[to]?.piece !== 'p' &&
        to < board.length - 8
      ) {
        used = true
        created.add(after[to])
      }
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
    return { humanWin: winner === 'humans', used, followUp, now }
  }

  for (let seats = 3; seats <= 8; seats++) {
    const loadouts = [[]]
    if ([3, 4, 8].includes(seats)) {
      const wishes = asyncChess.wishes('humans')
      const trade = wishes.find((w) => w.id === 'trade')
      for (const w of wishes) {
        if (!w.unique || !canTake(w, [], seats - 1)) continue
        loadouts.push([w.id])
        if (canTake(trade, [w.id], seats - 1)) loadouts.push([w.id, trade.id])
      }
      loadouts.push(['guard'], ['army'])
    }
    const results = []
    for (const picks of loadouts) {
      const games = Array.from({ length: 100 }, (_, i) => simulate(seats, picks, i + 1))
      results.push({
        seats,
        wish: picks.join('+') || 'baseline',
        humanWins: games.filter((g) => g.humanWin).length,
        under10s: games.filter((g) => g.now < 10000).length,
        roundsUsed: games.filter((g) => g.used).length,
        movedAgain: games.filter((g) => g.followUp).length,
        meanSeconds: (games.reduce((sum, g) => sum + g.now, 0) / games.length / 1000).toFixed(2),
      })
    }
    console.table(results)
  }
} finally {
  Math.random = random
  await vite.close()
}
