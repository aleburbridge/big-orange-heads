import type { Round } from '../types'
import { decodeImage } from '../imageAssets'
import { portrait, type Mask } from '../genie/selection'
import { hurdleSound } from './raceAudio'
import { drawResults } from './raceResults'
import { element } from './shared'
import { railAction, slowdownAt, standings, type Runner, type finishOrder } from './raceField'
import { blast, hurdle, rail } from './raceHurdles'
import { scenery } from './raceScenery'
import { applySilks, numberDiscs, raceImage, trackRunners } from './raceSilks'
import {
  gapLabel,
  leader,
  lanes,
  lap,
  progressAt,
  raceCamera,
  raceView,
  runningTime,
  trackPoint,
} from './raceTrack'

// The prototype recorded a 32 × 28 tile map every five video frames.
// Only scenery comes from the recording. Positions always come from this race.
const base = import.meta.env.BASE_URL + 'race/'
async function course() {
  const response = await fetch(base + 'course.bin')
  if (!response.ok || !response.body) throw Error('Course unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return new Uint16Array(await new Response(stream).arrayBuffer())
}

function load(mask?: Mask) {
  return Promise.all([
    course(),
    raceImage('course.webp'),
    trackRunners(),
    raceImage('turns.webp'),
    numberDiscs(),
    raceImage('results.webp'),
    raceImage('wood.webp'),
    raceImage('hurdle-blast.webp').catch(() => undefined),
    raceImage('nitro.webp').catch(() => undefined),
    raceImage('banana.webp').catch(() => undefined),
    raceImage('shock.webp').catch(() => undefined),
    decodeImage(portrait(mask, 'genieHorse')).catch(() => undefined),
  ])
}

function prepare(assets: Awaited<ReturnType<typeof load>>) {
  const [tiles, sheet, runners, horse, discs, results, wood, fire, trail, peel, wave, rider] = assets
  return {
    map: scenery(tiles, sheet),
    cutouts: transparentRunners(runners),
    runners,
    horse,
    discs,
    results,
    wood,
    fire,
    trail,
    peel,
    wave,
    rider,
  }
}
type Art = ReturnType<typeof prepare>
// Reuse the prepared track for the three examples on one playbill. Race
// positions, sounds and camera state still belong to each individual round.
const playbills = new WeakMap<HTMLElement, Art>()

// The human sheet bakes turf underneath every horse. Keep it on the
// ground when a rider leaves the track.
function transparentRunners(runners: HTMLCanvasElement) {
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

function drawShadow(c: CanvasRenderingContext2D, angle: number) {
  const depth = Math.abs(Math.sin(angle))
  c.save()
  c.translate(0, 17.5 - 9.5 * depth)
  c.rotate(Math.atan2(Math.sin(angle) * 0.6, Math.cos(angle)))
  c.scale(20 - 4 * depth, 2.5 + 2.5 * depth)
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

// Saddle positions in the five rows of turns.webp, in 192 × 144 cell pixels.
// Each view has its own vertical motion as the horse gallops.
const saddleX = [98, 93, 96, 98, 96]
const saddleY = [
  [51, 51, 51, 50, 48, 46, 44, 43, 43, 44, 44, 45, 44, 44, 45, 45, 45, 46, 48, 49, 50, 49, 49, 51],
  [52, 52, 52, 51, 49, 47, 46, 46, 46, 47, 49, 49, 50, 50, 50, 50, 50, 50, 52, 51, 52, 51, 50, 52],
  [56, 56, 56, 55, 54, 53, 52, 52, 52, 52, 53, 53, 53, 53, 53, 54, 54, 54, 55, 55, 56, 55, 55, 56],
  [51, 50, 50, 49, 48, 46, 44, 44, 44, 44, 44, 45, 45, 45, 45, 45, 45, 46, 48, 49, 50, 49, 49, 51],
  [52, 52, 52, 51, 50, 49, 48, 48, 48, 48, 48, 49, 49, 49, 49, 49, 49, 49, 51, 51, 52, 51, 51, 52],
]

// Reveal the whole field together after the last pick. Keep each group under
// its numbered disc, including a prediction on a horse with no backers.
export function showBets(screen: HTMLElement, field: Runner[], prediction: number) {
  const strip = element(screen, 'div', 'ar-bets')
  for (const horse of field) {
    const slot = element(strip, 'div', 'ar-bet')
    slot.role = 'group'
    slot.ariaLabel = '#' + horse.number + ' ' + horse.name
    if (horse.backers.length) {
      const names = element(slot, 'div', 'ar-backers')
      for (const name of horse.backers) {
        const label = element(names, 'span', '', name)
        label.style.setProperty('--letters', String(Array.from(name).length))
      }
    }
    if (horse.number === prediction) element(slot, 'b', 'ar-prediction', 'Genie predicts last')
  }
  return strip
}

export function broadcast(screen: HTMLElement, total: number, round: Round) {
  applySilks(screen)
  const tv = element(screen, 'canvas', 'ar-broadcast')
  const scale = round.silent ? 2 : 4
  tv.width = 256 * scale
  tv.height = 224 * scale
  tv.role = 'img'
  const ctx = tv.getContext?.('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  const sound = round.silent ? undefined : hurdleSound()
  // Remember first contact per lane and fence across repaints and reconnects.
  const hits = lanes.map(() => 0)
  let lastFront = 0,
    panStart = 0,
    panOffset = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let art = round.silent ? playbills.get(round.screen) : undefined
  let stopped = false
  let lastTick = -1
  let lastSummary = ''
  let latest: (() => void) | undefined
  const fallback = element(screen, 'div', 'ar-results')
  fallback.hidden = true

  function paint(
    c: CanvasRenderingContext2D,
    assets: Art,
    field: Runner[],
    elapsed: number,
    positions: number[],
    front: number,
  ) {
    const { map, cutouts, runners, horse, discs, wood, fire, trail, peel, wave, rider } = assets
    const still = reduced.matches
    // An unpicked finisher can leave the leader far behind. Ease back to
    // the next running horse along the oval without zooming or cutting.
    if (front < lastFront) {
      panOffset = lastFront - front + panOffset * Math.max(0, 1 - (elapsed - panStart) / 450) ** 2
      panStart = elapsed
    }
    lastFront = front
    const follow = Math.min(1, front + panOffset * Math.max(0, 1 - (elapsed - panStart) / 450) ** 2)
    const home = trackPoint(0, 0)
    const project = (progress: number, side: number) =>
      still
        ? { x: (front - progress) * lap - 0.45 * side, y: home.y + side, angle: 0 }
        : trackPoint(progress, side)
    const pack = field.map((h, i) => {
      const side = lanes[i]
      const progress = positions[i]
      return { h, side, progress, ...project(progress, side) }
    })

    const camera = raceCamera(follow, still)
    c.save()
    c.translate(camera.x, camera.y)
    c.scale(camera.zoom, camera.zoom)
    const start = front < 0.5
    map.draw(c, start, still)
    // Sort the fence sections and riders by their feet, not the height of
    // the jump. A flying rider must stay in front of its own rail.
    const sprites: { depth: number; draw: () => void }[] = []
    for (const { h, x, y, progress, side, angle } of pack) {
      const { row, mirror, facing } = raceView(angle, h.genie ? (horse.height / 144 - 1) / 2 : 2)
      const slow = slowdownAt(h, elapsed)
      // Audio follows the race clock even when an impact is off camera.
      while (hits[h.number - 1] < h.rails.length) {
        const i = hits[h.number - 1]++
        const { action } = h.rails[i]
        if (action === 'smash') sound?.smash()
        else if (action === 'miss') sound?.bonk(h.number)
      }
      if (peel)
        for (const p of h.peels) {
          const spot = project(p.progress, side)
          const age = p.hit === undefined ? 0 : elapsed - p.hit
          if (age >= 350) continue
          c.save()
          const t = still ? 1 : Math.min(1, (elapsed - p.thrown) / 280)
          c.translate(spot.x, spot.y - 6 - 50 * (1 - t) - (still ? 0 : 17 * Math.sin((Math.PI * age) / 350)))
          if (!still) c.rotate((1 - t) * 4 + age / 70)
          c.globalAlpha = 1 - age / 350
          c.drawImage(peel, -13, -13, 26, 26)
          c.restore()
        }
      let lift = 0
      let offset = 0
      for (const [i, fence] of h.course.fences.entries()) {
        const post = project(fence, side)
        const screenX = camera.x + post.x * camera.zoom
        const screenY = camera.y + post.y * camera.zoom
        if (screenX < -64 || screenX > 320 || screenY < -64 || screenY > 288) continue
        const gap = (progress - fence) * lap
        const action = railAction(h, i, elapsed)
        const { jump, impact } = hurdle(gap, action)
        if (jump) {
          lift = still ? 24 : jump
          offset = gap
        }
        const hitAt = h.rails[i]?.at
        if (h.shockRange && wave && hitAt !== undefined && elapsed - hitAt < 640) {
          const t = (elapsed - hitAt) / 640
          const radius = Math.min(190, (lap * h.shockRange) / total) * (still ? 1 : 1 - (1 - t) ** 2)
          c.save()
          c.globalAlpha = 1 - t
          c.drawImage(wave, post.x - radius, post.y - radius, radius * 2, radius * 2)
          c.restore()
        }
        if (action === 'smash' && fire && hitAt !== undefined) {
          sprites.push({
            depth: Math.min(post.y, y) - 1,
            draw: () => blast(c, fire, post.x, post.y, elapsed - hitAt, still),
          })
        }
        const dx = still ? -0.45 : -Math.sin(post.angle)
        sprites.push({
          depth: jump ? y - 1 : post.y,
          draw: () => rail(c, wood, post.x, post.y, post.angle, dx, impact, still),
        })
      }
      if (h.crossed !== undefined) continue
      sprites.push({
        depth: y,
        draw: () => {
          c.save()
          if (start && !still && progress * lap < 64) {
            // Reveal from the front of the gate, including the long tail.
            c.beginPath()
            c.rect(-150, home.y - 112, 130, 200)
            c.clip()
          }
          c.translate(x, y - 12)
          const pitch = lift && !still ? (-0.23 * Math.abs(Math.cos(angle)) * offset) / 42 : 0
          if (trail && elapsed < h.nitroUntil) {
            c.save()
            // Raise the origin in screen space so it stays on the back in both directions.
            c.translate(0, -lift - (h.genie ? 6 : 4))
            c.rotate(angle + pitch)
            const frame = still ? 0 : Math.floor(elapsed / 62.5) % 8
            c.drawImage(trail, frame * 128, 0, 128, 64, h.genie ? 13 : 7, -9, 36, 18)
            c.restore()
          }
          if (h.bananaUntil > elapsed && peel) c.drawImage(peel, -10, -43, 20, 20)
          if (h.genie) {
            const pose = still ? 0 : Math.floor(runningTime(h, elapsed) / 50) % 24
            if (slow) c.globalAlpha = still ? 0.55 : Math.floor((elapsed - slow.start) / 167) % 2 ? 1 : 0.28
            const width = 48 * 1.5
            const height = (width * 144) / 192
            // Epona's shadow changes direction on the same frame as the sprite.
            drawShadow(c, facing)
            if (mirror) c.scale(-1, 1)
            c.shadowOffsetY = scale
            c.shadowColor = '#001a17a8'
            c.drawImage(horse, pose * 192, row * 144, 192, 144, -width / 2, -height / 2 - 3, width, height)
            if (rider) {
              // The Ready cutout faces right, with its center at (180, 75).
              // Reflect it inside the same transform as Epona and seat it on the saddle.
              const unit = width / 192
              c.translate((saddleX[row] - 96) * unit, (saddleY[row][pose] - 72) * unit - 3)
              c.scale(-1, 1)
              c.drawImage(rider, -90 * unit, -58 * unit, width, 150 * unit)
            }
          } else {
            const i = h.number - 1
            const pose = still ? 0 : (Math.floor(runningTime(h, elapsed) / 120) + i) % 4
            if (lift || slow) {
              c.save()
              c.scale(0.78, 0.72)
              drawShadow(c, angle)
              c.restore()
              if (slow) {
                // Keep the ground shadow steady while the rider and horse blink.
                const dim = Math.floor(((elapsed - slow.start) * 6) / 1000) % 2 === 0
                c.globalAlpha = still ? 0.55 : dim ? 0.28 : 1
              } else {
                c.translate(0, -lift)
                if (pitch) c.rotate(pitch)
              }
            }
            if (mirror) c.scale(-1, 1)
            const sheet = lift || slow || elapsed < h.nitroUntil ? cutouts : runners
            c.drawImage(sheet, pose * 48, (row * 8 + i) * 48, 48, 48, -24, -24, 48, 48)
          }
          c.restore()
        },
      })
    }
    for (const sprite of sprites.sort((a, b) => a.depth - b.depth)) sprite.draw()
    c.restore()
    // Stable slots leave the differences readable as the field stretches.
    c.drawImage(map.ribbon, 18, 8, 220, 16, 2, 3, 252, 21)
    const lead = pack.find((p) => p.progress === front)!
    c.save()
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    for (const p of pack) {
      const x = 5 + (p.h.number - 1) * 62
      c.drawImage(discs, 0, (p.h.number - 1) * 16, 16, 16, x, 5, 16, 16)
      const gap = gapLabel(front, p.progress, total)
      const behind = p.progress < front
      c.fillStyle = behind ? '#fff5d6' : '#ffdf46'
      if (behind) {
        c.save()
        c.translate(x + 23, 13)
        c.rotate(Math.atan2(p.y - lead.y, p.x - lead.x))
        c.font = 'bold 15px sans-serif'
        c.fillText('➤', 0, 0)
        c.restore()
      }
      c.font = 'bold 12px monospace'
      c.fillText(gap, x + (behind ? 44 : 35), 14, behind ? 29 : 36)
    }
    c.restore()
  }

  function update(
    field: Runner[],
    elapsed: number,
    times: number[],
    finish?: ReturnType<typeof finishOrder>,
  ) {
    const winner = finish?.winner
    const tick = reduced.matches ? Math.floor((elapsed * 12) / 1000) : elapsed
    if (stopped || (tick === lastTick && !winner)) return
    lastTick = tick
    const order = finish?.order ?? field.slice().sort(standings)
    const positions = field.map((h) => progressAt(h, elapsed, total))
    const front = leader(positions)
    const summary = order
      .map((h) => {
        const picked = h.backers.length ? '' : ' (unpicked)'
        const slowed = !winner && slowdownAt(h, elapsed) ? ' (slowed)' : ''
        const gap = winner ? '' : ' · ' + gapLabel(front, positions[h.number - 1], total)
        return `#${h.number} ${h.name} ${h.distance}/${total}${picked}${slowed}${gap}`
      })
      .join(', ')
    if (summary !== lastSummary || winner) {
      lastSummary = summary
      tv.ariaLabel =
        (winner ? winner.name + ' won in ' + (times[0] / 1000).toFixed(1) + 's. ' : '') +
        summary +
        (finish?.bonus ? ' · Correct last-place pick. Humans lose 5 IQ.' : '')
      fallback.textContent = tv.ariaLabel
    }
    latest = () => {
      if (!art || !ctx || stopped) return
      if (finish) {
        drawResults(ctx, art.results, art.discs, round.roundNumber, times, finish)
        tv.classList.add('ar-result-board')
      } else paint(ctx, art, field, elapsed, positions, front)
    }
    latest()
  }
  void document.fonts
    .load('16px "Race Gothic"')
    .then(() => latest?.())
    .catch(() => {})
  if (!art) {
    void load(round.players.find((p) => p.id === round.genieId)?.mask)
      .then((assets) => {
        if (stopped) return
        art = prepare(assets)
        if (round.silent) playbills.set(round.screen, art)
        latest?.()
      })
      .catch(() => {
        if (stopped) return
        tv.hidden = true
        fallback.hidden = false
      })
  }
  return {
    update,
    pause: sound?.pause,
    stop() {
      stopped = true
      sound?.stop()
      latest = undefined
    },
  }
}
