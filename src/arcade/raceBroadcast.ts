import { drawResults } from './raceResults'
import { element } from './shared'
import type { Stride } from './race'

// The prototype recorded a 32 × 28 tile map every five video frames.
// Only scenery comes from the recording. Positions always come from this race.
const base = import.meta.env.BASE_URL + 'race/'
async function image(file: string) {
  const img = new Image()
  img.src = base + file
  await img.decode()
  return img
}

async function course() {
  const response = await fetch(base + 'course.bin')
  if (!response.ok || !response.body) throw Error('Course unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return new Uint16Array(await new Response(stream).arrayBuffer())
}

function load() {
  return Promise.all([
    course(),
    image('course.png'),
    image('field.png'),
    image('turns.webp'),
    image('numbers.png'),
    image('results.png'),
  ])
}

type Art = Awaited<ReturnType<typeof load>>
type Entry = { player: { id: string; name: string }; state: Stride }

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const framesPerSample = 5
const videoHz = 60.0988
// Left edge of the stall doors in successive five-frame samples from frame 640.
const gate = [98, 99, 101, 116, 126, 139, 151, 161, 171, 179, 189, 198, 208, 216, 226, 236, 245]
// First five-frame sample with each new heading in the prototype’s recorded rider poses.
const bends = [2125, 2585, 3095, 3510, 4450, 4860, 5570, 6160]

// Each shot rolls at the original video rate. The leader cues a cut, never
// a speed-up. Skip intervening footage as in the prototype's short heat.
const shots = [
  { progress: 0, frame: 640 }, // stalls
  { progress: 0.25, frame: 2130 }, // first turn
  { progress: 0.5, frame: 3400 }, // back straight
  { progress: 0.7, frame: 4420 }, // far bend
  { progress: 0.875, frame: 6840 }, // last ten strides of an 80-unit heat
]

export function raceCamera() {
  let shot = 0
  let started: number | undefined
  return (progress: number, tick: number) => {
    if (progress <= 0) return shots[0].frame
    if (progress >= 1) return 6980
    started ??= tick
    while (shot + 1 < shots.length && progress >= shots[shot + 1].progress) {
      shot++
      started = tick
    }
    const frame = shots[shot].frame + (tick - started) * framesPerSample
    // A stalled field must not run into the next shot or cross the post.
    return Math.min(frame, shots[shot + 1]?.frame ?? 6950)
  }
}

export function raceView(frame: number) {
  // Snap the artwork on the recorded sample. Ease only the spacing of the pack.
  let direction = 0
  let turns = 0
  for (const bend of bends) {
    if (frame >= bend) direction++
    const t = clamp((frame - bend + 100) / 200)
    turns += t * t * (3 - 2 * t)
  }
  const row = [0, 1, 2, 1, 0, 3, 4, 3, 0][direction]
  const mirror = direction >= 3 && direction <= 5
  return { row, mirror, angle: (turns * Math.PI) / 4 }
}

// Ground-plane projection for each camera in turns.webp. The rider transform
// also reflects this polygon on the return leg.
const shadows = [
  { y: 17.5, angle: 0, length: 20, width: 2.5 },
  { y: 13, angle: 0.48, length: 17, width: 4 },
  { y: 8, angle: Math.PI / 2, length: 16, width: 5 },
  { y: 13, angle: -0.48, length: 17, width: 4 },
  { y: 8, angle: -Math.PI / 2, length: 16, width: 5 },
]

function drawShadow(c: CanvasRenderingContext2D, row: number) {
  const { y, angle, length, width } = shadows[row]
  c.save()
  c.translate(0, y)
  c.rotate(angle)
  c.scale(length, width)
  c.fillStyle = '#0324199e'
  c.beginPath()
  c.moveTo(-1, 0.2)
  c.lineTo(-0.64, -1)
  c.lineTo(0.6, -1)
  c.lineTo(1, 0.2)
  c.lineTo(0.54, 1)
  c.lineTo(-0.62, 1)
  c.fill()
  c.restore()
}

// The strip slides off the screen on the two vertical stretches and at the post.
function ribbon(frame: number) {
  for (const [start, end] of [
    [1050, 2580],
    [3100, 4860],
    [5580, 6150],
  ]) {
    if (frame < start || frame >= end + 160) continue
    if (end === 6150 && frame >= end) break
    return Math.round(7 - 24 * (1 - Math.min(1, (frame - start) / 165, (end + 160 - frame) / 160)))
  }
  return -24
}

function backdrop(ctx: CanvasRenderingContext2D, [tiles, turf]: Art, frame: number) {
  const start = Math.round((frame - 550) / framesPerSample) * 896
  for (let i = 0; i < 896; i++) {
    const tile = tiles[start + i]
    ctx.drawImage(turf, (tile % 128) * 8, (tile >> 7) * 8, 8, 8, (i % 32) * 8, (i >> 5) * 8, 8, 8)
  }
}

export function broadcast(
  screen: HTMLElement,
  entries: Entry[],
  genieId: string,
  total: number,
  now: () => number,
  round: number,
) {
  const tv = element(screen, 'canvas', 'ar-broadcast')
  // Keep the course pixelated, but give Epona the detail of the original 3D render.
  const scale = 4
  tv.width = 256 * scale
  tv.height = 224 * scale
  tv.role = 'img'
  const ctx = tv.getContext?.('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  const times: number[] = []
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const field = entries.map(({ player, state }, i) => ({
    i,
    name: player.name,
    genie: player.id === genieId,
    state,
    distance: state.distance,
    start: state.distance,
    side: (i / (entries.length - 1) - 0.5) * 94,
  }))
  const camera = raceCamera()
  const startingLead = Math.max(...field.map((h) => h.distance))
  let art: Art | undefined
  let fallback: HTMLElement | undefined
  let paused = false,
    stopped = false,
    finished = false
  let request = 0,
    lastTick = -1

  function paint(c: CanvasRenderingContext2D, assets: Art, tick: number) {
    const [, , runners, horse, discs] = assets
    const still = reduced.matches
    const order = field.slice().sort((a, b) => b.distance - a.distance)
    const lead = order[0].distance
    // A head start should not hold everyone in the stalls until that horse moves.
    const breakaway = Math.max(...field.map((h) => h.distance - h.start))
    const progress = Math.max(
      Math.min(0.05, breakaway / total),
      clamp((lead - startingLead) / Math.max(1, total - startingLead)),
    )
    const frame = still ? 1500 : camera(progress, tick)
    backdrop(c, assets, frame)
    const { row, mirror, angle } = raceView(frame)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const doors = gate[(frame - 640) / framesPerSample]
    const exit = 126 - 24 * clamp((frame - 640) / 15) + 10 * clamp((frame - 655) / 15)
    const open = clamp((frame - 670) / 130)
    const home = clamp((progress - 0.875) / 0.125)
    const stride = still || !progress ? 0 : tick * framesPerSample
    // Steer toward the rail on bends. Leave space between horses abreast,
    // but let them cross behind one another once there is a gap to pass.
    const pack = field.map((h) => {
      const gap = (lead - h.distance) / total
      const lag = 134 * (1 - Math.exp(-gap * 6))
      const drift = still ? 0 : 32 * Math.sin(progress * 14 + h.i * 2.4)
      const target = drift - 14 * Math.abs(sin) + Math.min(lag, 45) * 0.4
      if (!still) h.side += (target - h.side) * 0.18
      return { h, lag }
    })
    for (let step = 0; step < 4; step++) {
      pack.forEach(({ h, lag }, index) => {
        for (let j = 0; j < index; j++) {
          const other = pack[j]
          const gap = Math.abs(lag - other.lag)
          const space = Math.min(26, 124 / (field.length - 1)) * clamp((44 - gap) / 25)
          const diff = h.side - other.h.side
          if (Math.abs(diff) >= space) continue
          const shift = ((diff < 0 ? -space : space) - diff) / 2
          h.side += shift
          other.h.side -= shift
        }
      })
    }
    const positions = pack.map(({ h: { i, genie, side }, lag }) => {
      const along = 52 - lag
      // On the home camera the post stops at x=106. Keep the leader's
      // nose short of it until the actual winning tap, even if play stalls.
      const x =
        frame >= 6840
          ? (finished ? 122 : 158 - 24 * home) + lag * (0.54 + 0.2 * home)
          : exit + open * (128 - exit - cos * along - sin * side)
      const y = 136 + (i - (field.length - 1) / 2) * 16
      const trackY = 130 - 10 * sin * sin - sin * along + cos * side
      return {
        i,
        genie,
        x: Math.round(x),
        y: Math.round(y + (trackY - y) * open),
      }
    })
    positions.sort((a, b) => a.y - b.y)
    c.save()
    if (doors !== undefined) {
      // Full-size horses emerge from behind the moving gate. Tails are
      // visible to its right in the opening shot of the cartridge race.
      c.beginPath()
      c.rect(0, 0, doors, 224)
      c.rect(doors + 39, 0, 256, 224)
      c.clip()
    }
    for (const { i, x, y, genie } of positions) {
      c.save()
      c.translate(x, y)
      if (mirror) c.scale(-1, 1)
      if (genie) {
        const pose = Math.floor(stride / 3.6) % 24
        drawShadow(c, row)
        c.shadowOffsetY = scale
        c.shadowColor = '#001a17a8'
        c.drawImage(horse, pose * 192, row * 144, 192, 144, -29, -25, 58, 50)
      } else {
        const pose = (Math.floor(stride / 7) + i) % 4
        c.drawImage(runners, pose * 48, (row * 8 + i) * 48, 48, 48, -24, -24, 48, 48)
      }
      c.restore()
    }
    c.restore()
    const ry = ribbon(frame)
    if (ry > -16) {
      const room = 192 - 14 * (field.length - 1)
      order.forEach(({ i, distance }, place) => {
        const offset = place * 14 + Math.round(room * clamp(((lead - distance) * 3) / total))
        c.drawImage(discs, 0, i * 16, 16, 16, mirror ? 216 - offset : 24 + offset, ry, 16, 16)
      })
    }
  }

  function draw() {
    if (!art || !ctx || stopped) return
    const tick = Math.floor((now() * videoHz) / (1000 * framesPerSample))
    if (tick !== lastTick || finished) {
      const blend = finished || reduced.matches ? 1 : 1 - 0.48 ** Math.max(1, tick - lastTick)
      for (const h of field) h.distance += (h.state.distance - h.distance) * blend
      if (finished) {
        const order = field.slice().sort((a, b) => b.distance - a.distance)
        drawResults(ctx, art[5], art[4], order, round, times)
        tv.classList.add('ar-result-board')
      } else paint(ctx, art, tick)
      lastTick = tick
    }
    if (!paused && !finished) request = requestAnimationFrame(draw)
  }
  function update() {
    const standings = field.slice().sort((a, b) => b.state.distance - a.state.distance)
    tv.ariaLabel = standings.map((h) => `#${h.i + 1} ${h.name} ${h.state.distance}/${total}`).join(', ')
    if (fallback) fallback.textContent = tv.ariaLabel
    const lead = standings[0].state.distance
    // Record actual splits even when the leader changes or gains a double step.
    if (lead >= total / 2) times[2] ??= now()
    if (lead >= total * 0.75) times[1] ??= now()
    if (lead === total) {
      times[0] = now()
      tv.ariaLabel = standings[0].name + ' won in ' + (times[0] / 1000).toFixed(1) + 's. ' + tv.ariaLabel
      finished = true
      cancelAnimationFrame(request)
      draw()
    }
  }
  update()
  // A late font can refresh the board without holding up the race.
  void document.fonts
    .load('16px "Race Gothic"')
    .then(() => {
      if (finished) draw()
    })
    .catch(() => {})
  load()
    .then((assets) => {
      art = assets
      draw()
    })
    .catch(() => {
      if (!stopped) {
        tv.hidden = true
        fallback = element(screen, 'div', 'ar-results', tv.ariaLabel ?? '')
      }
    })
  return {
    update,
    pause(value: boolean) {
      paused = value
      cancelAnimationFrame(request)
      if (!paused) draw()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(request)
    },
  }
}
