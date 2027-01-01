import { drawResults } from './raceResults'
import { element } from './shared'
import { standings, type Runner } from './raceField'
import { fences, hurdle, rail } from './raceHurdles'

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
    image('ganondorf-turns.webp'),
    image('numbers.png'),
    image('results.png'),
    image('wood.png'),
  ])
}

type Art = Awaited<ReturnType<typeof load>>
// The human sheet bakes turf underneath every horse. Keep it on the
// ground when a rider leaves the track.
function jumpSheet(runners: HTMLImageElement) {
  const sheet = document.createElement('canvas')
  sheet.width = runners.width
  sheet.height = runners.height
  const ctx = sheet.getContext('2d')!
  ctx.drawImage(runners, 0, 0)
  const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) if (d[i] === 16 && d[i + 1] === 74 && d[i + 2] === 24) d[i + 3] = 0
  ctx.putImageData(pixels, 0, 0)
  return sheet
}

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
  { progress: 0.875, frame: 6840 }, // final eighth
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

// Ground-plane projection for each camera in ganondorf-turns.webp. The rider transform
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

export function broadcast(screen: HTMLElement, total: number, round: number) {
  const tv = element(screen, 'canvas', 'ar-broadcast')
  const scale = 4
  tv.width = 256 * scale
  tv.height = 224 * scale
  tv.role = 'img'
  const ctx = tv.getContext?.('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const camera = raceCamera()
  let art: Art | undefined
  let jumping: HTMLCanvasElement
  let stopped = false
  let lastTick = -1
  let latest: (() => void) | undefined
  const fallback = element(screen, 'div', 'ar-results')
  fallback.hidden = true

  function paint(c: CanvasRenderingContext2D, assets: Art, field: Runner[], tick: number, elapsed: number) {
    const [, , runners, horse, discs, , wood] = assets
    const still = reduced.matches
    const order = field.slice().sort(standings)
    const lead = Math.max(...field.filter((h) => h.backers).map((h) => h.distance))
    const startingLead = Math.max(...field.map((h) => h.lead))
    const progress = clamp((lead - startingLead) / Math.max(1, total - startingLead))
    const frame = still ? 1500 : camera(progress, tick)
    backdrop(c, assets, frame)
    const { row, mirror, angle } = raceView(frame)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const doors = gate[(frame - 640) / framesPerSample]
    const exit = 126 - 24 * clamp((frame - 640) / 15) + 10 * clamp((frame - 655) / 15)
    const open = clamp((frame - 665) / 70)
    const home = clamp((progress - 0.875) / 0.125)
    const stride = still || !progress ? 0 : tick * framesPerSample
    // Use one projection for horses and timber. The rails meet at the
    // lane edges even on the bends, with a small skew on the side view.
    const laneX = -sin + (frame >= 4420 ? 0.55 : -0.55) * cos ** 2
    const courseLength = Math.max(1, total - startingLead)
    const positions = field.map((h) => {
      const i = h.number - 1
      const fraction = still || h.crossed !== undefined ? 0 : clamp(1 - (h.next - elapsed) / h.strideMs)
      const distance = Math.min(total, h.distance + fraction * (h.gallop && h.steps % 6 === 5 ? 2 : 1))
      return { h, i, position: (distance - startingLead) / courseLength, side: (i - 1.5) * 36 }
    })
    const front = Math.max(...positions.map((p) => p.position))
    const span = front - Math.min(...positions.map((p) => p.position))
    const zoom = Math.min(840, 124 / Math.max(0.01, span))
    const project = (position: number, side: number, exiting = false) => {
      const lag = (front - position) * zoom
      const along = 36 - lag
      const x =
        frame >= 6840
          ? 162 - 26 * home + lag * 0.72
          : exit + (exiting ? open : 1) * (128 - exit - cos * along + laneX * side)
      const y = 128 + side + open * (-10 * sin * sin - sin * along + (cos - 1) * side)
      return { x: Math.round(x), y: Math.round(y) }
    }
    const ry = ribbon(frame)
    const pack = positions
      .map((p) => ({ ...p, ...project(p.position, p.side, true) }))
      .sort((a, b) => a.y - b.y)
    c.save()
    if (doors !== undefined) {
      c.beginPath()
      c.rect(0, 0, doors, 224)
      c.rect(doors + 39, 0, 256, 224)
      c.clip()
    }
    for (const { h, i, x, y, position, side } of pack) {
      const nearest = fences.reduce((a, b) => (Math.abs(position - a) < Math.abs(position - b) ? a : b))
      const offset = position - nearest
      const { jump } = hurdle(offset, h.genie)
      const lift = still && jump ? 24 : jump
      const barriers = (behind: boolean) => {
        if (!open) return
        c.save()
        c.beginPath()
        c.rect(0, Math.max(0, ry + 16), 256, 224)
        c.clip()
        for (const fence of fences) {
          const gap = position - fence
          if ((gap * sin <= 0 || (lift > 0 && fence === nearest)) !== behind) continue
          const post = project(fence, side)
          if (post.x < -42 || post.x > 298 || post.y < -40 || post.y > 260) continue
          rail(c, wood, post.x, post.y + 12, angle, laneX, hurdle(gap, h.genie).impact, still)
        }
        c.restore()
      }
      barriers(true)
      if (h.crossed !== undefined) {
        barriers(false)
        continue
      }
      c.save()
      c.translate(x, y)
      if (mirror) c.scale(-1, 1)
      if (h.genie) {
        const pose = Math.floor(stride / 1.8) % 24
        const width = 48 * 1.5
        const height = (width * 144) / 192
        drawShadow(c, row)
        c.shadowOffsetY = scale
        c.shadowColor = '#001a17a8'
        c.drawImage(horse, pose * 192, row * 144, 192, 144, -width / 2, -height / 2 - 3, width, height)
      } else {
        const pose = (Math.floor(stride / 7) + i) % 4
        if (lift) {
          c.save()
          c.scale(0.78, 0.72)
          drawShadow(c, row)
          c.restore()
          c.translate(0, -lift)
          if (!still) c.rotate((-0.23 * Math.abs(cos) * offset) / 0.042)
        }
        c.drawImage(lift ? jumping : runners, pose * 48, (row * 8 + i) * 48, 48, 48, -24, -24, 48, 48)
      }
      c.restore()
      barriers(false)
    }
    c.restore()
    if (ry > -16) {
      const room = 192 - 14 * (field.length - 1)
      order.forEach(({ number, distance }, place) => {
        const offset = place * 14 + Math.round(room * clamp(((order[0].distance - distance) * 3) / total))
        c.drawImage(discs, 0, (number - 1) * 16, 16, 16, mirror ? 216 - offset : 24 + offset, ry, 16, 16)
      })
    }
  }

  function update(field: Runner[], elapsed: number, times: number[], winner?: Runner) {
    const tick = Math.floor((elapsed * videoHz) / (1000 * framesPerSample))
    if (stopped || (tick === lastTick && !winner)) return
    lastTick = tick
    const order = field.slice().sort(standings)
    const summary = order
      .map(
        (h) =>
          '#' + h.number + ' ' + h.name + ' ' + h.distance + '/' + total + (h.backers ? '' : ' (unpicked)'),
      )
      .join(', ')
    tv.ariaLabel = (winner ? winner.name + ' won in ' + (times[0] / 1000).toFixed(1) + 's. ' : '') + summary
    fallback.textContent = tv.ariaLabel
    latest = () => {
      if (!art || !ctx || stopped) return
      if (winner) {
        drawResults(ctx, art[5], art[4], order, round, times, winner)
        tv.classList.add('ar-result-board')
      } else paint(ctx, art, field, tick, elapsed)
    }
    latest()
  }
  void document.fonts
    .load('16px "Race Gothic"')
    .then(() => latest?.())
    .catch(() => {})
  load()
    .then((assets) => {
      if (stopped) return
      jumping = jumpSheet(assets[2])
      art = assets
      latest?.()
    })
    .catch(() => {
      if (stopped) return
      tv.hidden = true
      fallback.hidden = false
    })
  return {
    update,
    stop() {
      stopped = true
      latest = undefined
    },
  }
}
