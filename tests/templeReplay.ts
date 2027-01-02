import options from '../spec/big-orange-heads-options.json'
import { texture } from '../src/arcade/temple/art'
import { draw, artReady, preload } from '../src/arcade/temple/draw'
import { createRace, endTicks, type Frame } from '../src/arcade/temple/match'
import { templeMove } from '../src/demo/templeBot'

const host = location.pathname === '/host'
// Both roles follow the same seven runners. A phone paints just seat zero.
const players = Array.from({ length: 7 }, (_, i) => ({
  name: String(i),
  id: String(i),
  iq: 100,
  hasOrangeHead: false,
  wishIds: [],
}))
const race = createRace({ players, options, genieId: 'genie', random: () => 0.14 })
const panels = players.slice(0, host ? 7 : 1).map(() => {
  const canvas = document.createElement('canvas')
  canvas.width = host ? 240 : 480
  canvas.height = host ? 427 : 854
  document.body.append(canvas)
  return canvas.getContext('2d', { alpha: false })!
})
const frames: Frame[][] = []
const examples: Frame[] = [race.frame(race.seats[0])]
let fell = false
const stride = host ? 2 : 1
let snapshot = race.seats.map(race.frame)
while (race.tick < 6000 && !race.winner) {
  if (race.tick % 4 === 0) snapshot = race.seats.map(race.frame)
  if (race.tick % 6 === 0)
    snapshot.forEach((f, i) => {
      const move = templeMove(f, i, race.tick + 1)
      if (move) race.input(players[i].id, move)
    })
  race.step()
  const runner = race.seats[0].runner
  if (!fell && runner.fall && runner.recovering < 60) {
    examples.push(race.frame(race.seats[0]))
    fell = true
  }
  // Replay four one-second windows of live running at the real paint cadence.
  if (race.tick % stride === 0 && [360, 900, 1500, 2220].some((t) => race.tick >= t && race.tick < t + 60))
    frames.push(race.seats.slice(0, panels.length).map(race.frame))
}
if (!race.first || frames.length !== 240 / stride) throw Error('Incomplete replay')
examples.push(race.frame(race.first))
for (let i = 0; i < endTicks - 30; i++) race.step()
examples.push(race.frame(race.first))

function shot(index: number) {
  const i = index % panels.length
  if (index < 12) paint(Math.floor(((index + 0.5) * frames.length) / 12))
  else
    draw(
      panels[i],
      race.course,
      examples[(index - 12) % examples.length],
      index >= 12 + examples.length,
      host,
    )
  return panels[i].canvas.toDataURL()
}

function paint(index: number) {
  const group = frames[index]
  for (let i = 0; i < group.length; i++) draw(panels[i], race.course, group[i], false, host)
}
const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
async function warm() {
  preload()
  const cat = new Image()
  cat.src = import.meta.env.BASE_URL + 'assets/sprites/temple/cat-poses.webp'
  await cat.decode()
  while (!artReady()) await frame()
  for (let i = 0; i < frames.length; i += 5) {
    await frame()
    paint(i)
  }
}
async function run() {
  const times = []
  const start = performance.now()
  for (let i = 0; i < frames.length; i++) {
    for (let j = 0; j < stride; j++) await frame()
    const before = performance.now()
    paint(i)
    times.push(performance.now() - before)
  }
  await frame()
  return { times, elapsed: performance.now() - start }
}

// Only the replay bundle labels the source textures.
const labels = new WeakMap<object, string>()
function identify() {
  for (const path of Object.keys(import.meta.glob('../assets/sprites/temple/26.2/textures/**/*.webp'))) {
    const key = path.split('/').pop()!.slice(0, -5)
    labels.set(texture(key), key)
  }
}
Object.assign(window, {
  replay: { warm, run, paint, count: frames.length, shot, shots: 12 + 2 * examples.length, labels, identify },
})
