// See docs/geen-balance.md for the standard runs and individual map checks.
import { parseArgs } from 'node:util'
import { createServer } from 'vite'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { wishes: { type: 'boolean' }, seats: { type: 'string' }, seed: { type: 'string' } },
})
const count = Number(positionals[0] ?? 100)
const twist = positionals[1] ?? 'classic'
const withWishes = values.wishes
const seed = Number(values.seed ?? 2027)
const sizes = values.seats === undefined ? [3, 4, 5, 6, 7, 8] : [Number(values.seats)]
if (!Number.isSafeInteger(seed) || seed < 0) throw Error('Expected a non-negative seed')
if (!Number.isInteger(sizes[0]) || sizes[0] < 3 || sizes[0] > 8) throw Error('Expected 3–8 seats')
if (!Number.isInteger(count) || count < 1) throw Error('Expected a positive number of games')
const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
})
try {
  const { play } = await vite.ssrLoadModule('/tests/geen-play.ts')
  const { twists } = await vite.ssrLoadModule('/src/arcade/geen/wishes.ts')
  if (twist !== 'all' && !twists.some(({ id }) => id === twist)) throw Error('Unknown twist')
  for (const { id } of twists) {
    if (twist !== 'all' && twist !== id) continue
    const rows = []
    for (const seats of sizes) {
      const games = Array.from({ length: count }, (_, i) => play(seats, seed + i * 9973, id, withWishes))
      const genie = games.filter((g) => g.winner === 'genie').length
      const workers = games.filter((g) => g.winner === 'humans').length
      const median = (key) => {
        const values = games.map((g) => g[key]).sort((a, b) => a - b)
        return (values[Math.floor((count - 1) / 2)] + values[Math.floor(count / 2)]) / 2
      }
      rows.push({
        seats,
        goal: games[0].goal,
        genie,
        workers,
        unfinished: count - genie - workers,
        'Queen %': ((genie / count) * 100).toFixed(1),
        'seconds (median)': +median('seconds').toFixed(1),
        'berries (median)': median('score'),
        'KOs (median)': median('kills'),
      })
    }
    console.log(id, withWishes ? 'with two wishes' : 'without wishes')
    console.table(rows)
  }
} finally {
  await vite.close()
}
