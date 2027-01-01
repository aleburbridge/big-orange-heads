import { genieFrame } from '../../genie/timing'
import { loadArt, orbSheet, ready, texture } from './art'
import { drawAnvils } from './anvil'
import { drawCat, loadCat, type CatPose } from './cat'
import { finish, type Course } from './course'
import { drawJake, loadJake } from './jake'
import { drawMarker } from './marker'
import { respawn } from './respawn'
import { drawWorld } from './world'
import { surface } from './worldTextures'
import {
  actionRate,
  experience,
  hz,
  introTicks,
  jumpTicks,
  recoveryTicks,
  rollTicks,
  trailBehind,
  trailTicks,
  type Frame,
  type Stride,
} from './match'

const runnerHeight = 298
// Camera-space sizing only. Keep the same world position and jump arc.
const jakeScale = 0.5
const opponentOpacity = 0.6
const genieTick = (tick: number) => (genieFrame((tick * 1000) / hz) * hz) / 1000
const clamp = (value: number) => Math.max(0, Math.min(1, value))
type Project = ReturnType<typeof drawWorld>
type Context = CanvasRenderingContext2D
// The clock is frozen during the countdown. Wait for the inline artwork
// before committing that one frame on either screen.
export { ready as artReady }
export function preload() {
  loadCat()
  loadJake()
  loadArt()
}

// Five pixels across, with a one-cell black outline like the video counter.
const digits = [
  [14, 17, 19, 21, 25, 17, 14],
  [4, 12, 4, 4, 4, 4, 14],
  [14, 17, 1, 2, 4, 8, 31],
  [30, 1, 1, 14, 1, 17, 14],
  [2, 6, 10, 18, 31, 2, 2],
  [31, 16, 30, 1, 1, 17, 14],
  [6, 8, 16, 30, 17, 17, 14],
  [31, 17, 1, 2, 4, 4, 4],
  [14, 17, 17, 14, 17, 17, 14],
  [14, 17, 17, 15, 1, 2, 12],
]
// Both screens read the same bar and digits. The phone sits the number between
// the hearts and hunger icons, while the host draws it larger for the room.
export function drawXp(c: Context, xp: number, host = false) {
  const { level, progress } = experience(xp)
  const x = host ? 0 : 78
  const y = host ? 28 : 702
  if (host) c.clearRect(0, 0, 324, 38)
  if (!ready()) return
  c.imageSmoothingEnabled = false
  c.drawImage(texture('experience_bar_background'), x, y, 324, 10)
  const fill = Math.floor(182 * progress)
  if (fill) c.drawImage(texture('experience_bar_progress'), 0, 0, fill, 5, x, y, (324 * fill) / 182, 10)
  if (!level) return
  const text = String(level)
  const size = host ? 3 : 2
  const start = x + 162 - Math.floor(((text.length * 6 - 1) * size) / 2)
  const top = y - 8 * size
  for (const border of [size, 0]) {
    c.fillStyle = border ? '#0e0c05' : '#95ed33'
    for (let i = 0; i < text.length; i++) {
      const rows = digits[Number(text[i])]
      for (let row = 0; row < 7; row++)
        for (let b = 0; b < 5; b++)
          if (rows[row] & (16 >> b))
            c.fillRect(
              start + (i * 6 + b) * size - border,
              top + row * size - border,
              size + 2 * border,
              size + 2 * border,
            )
    }
  }
}
const inventory = [
  'cod',
  'salmon',
  'string',
  'tropical_fish',
  'milk_bucket',
  null,
  null,
  null,
  'totem_of_undying',
]
function hud(c: Context, f: Frame, ending: number) {
  c.save()
  c.imageSmoothingEnabled = false
  const hearts = Math.round(clamp((ending - 1.05) / 1.25) * 10)
  for (let i = 0; i < 10; i++) {
    const offset = Math.round(i * 14.4)
    c.drawImage(texture('container'), 78 + offset, 684, 16, 16)
    if (i < hearts || i === 0) c.drawImage(texture(i < hearts ? 'full' : 'half'), 78 + offset, 684, 16, 16)
    c.drawImage(texture('food_empty'), 386 - offset, 684, 16, 16)
    c.drawImage(texture('food_full'), 386 - offset, 684, 16, 16)
  }
  drawXp(c, f.xp)
  c.drawImage(texture('hotbar'), 78, 715, 324, 39)
  c.drawImage(texture('hotbar_selection'), 219, 713, 42, 41)
  inventory.forEach((name, i) => {
    if (name) c.drawImage(texture(name), 83 + Math.round(i * 35.6), 720, 29, 29)
  })
  c.restore()
}

function treasure(
  c: Context,
  project: Project,
  distance: number,
  time: number,
  ending: number,
  held: boolean,
) {
  if (finish - distance > 46 || ending > 3.2) return
  const p = project(0, finish - distance)
  const w = p.scale * 1.44
  c.fillStyle = '#c57a11'
  c.fillRect(p.x - w / 2, p.y - w * 0.31, w, w * 0.68)
  c.drawImage(texture('gold_block'), p.x - w / 2, p.y - w * 0.35, w, w * 0.66)
  const beam = c.createLinearGradient(p.x - w * 0.6, 0, p.x + w * 0.6, 0)
  beam.addColorStop(0, '#ffd56700')
  beam.addColorStop(0.5, '#ffdd8866')
  beam.addColorStop(1, '#ffd56700')
  c.fillStyle = beam
  c.fillRect(p.x - w * 0.6, 0, 1.2 * w, p.y)
  if (held) return
  const bite = clamp((ending - 1.1) * 1.8)
  const size = w * 1.2 * (1 - bite)
  if (size > 0) {
    c.save()
    c.translate(p.x, p.y - w * (1.07 + 0.06 * Math.sin(time * 5)))
    c.rotate(0.25 * Math.sin(time * 4))
    c.drawImage(texture('salmon'), -size * 0.5, -size * 0.5, size, size)
    c.restore()
  }
}

// Let the runner catch up to a drifting orb, then accelerate it into the
// runner. Progress follows course distance, so pause and reconnect keep the
// same pose. Only the host awards XP when the runner crosses the row.
const pullRange = 2.6
function orbs(
  c: Context,
  project: Project,
  course: Course,
  f: Frame,
  time: number,
  reduced: boolean,
  front: boolean,
) {
  const limit = front ? pullRange : 31
  const canPull = !reduced && f.tick >= introTicks && !f.winner && !f.recovering
  for (let i = Math.min(course.orbs.length - 1, Math.floor(f.distance + limit) - 1); i >= 0; i--) {
    const { z, lane } = course.orbs[i]
    const ahead = z - f.distance
    if (ahead <= (front ? 0 : -trailBehind)) break
    if (ahead <= 0 && f.collected.includes(z)) continue
    const gap = Math.abs(lane - f.x)
    const pulling = canPull && ahead > 0 && ahead <= pullRange && gap <= f.reach
    if (front !== pulling) continue
    const lift = course.jumpAt(z) ? 1.13 : course.jumpAt(z - 1) || course.jumpAt(z + 1) ? 0.55 : 0
    const height = 0.68 + lift + 0.08 * Math.sin(i * 2 + time * 6)
    const p = project(lane, ahead, height)
    let size = p.scale * 0.74
    const phase = Math.floor(i * 3.72 + time * 12) % 12
    c.globalAlpha = clamp((31 - ahead) / 12) * clamp(ahead + trailBehind)
    if (pulling) {
      const t = clamp(1 - ahead / pullRange)
      const pull = t * (0.45 + 0.55 * t * t)
      const start = project(lane, pullRange, height)
      const target = project(f.x, 0)
      const jump = f.jump ? stride(f, f.tick, false, f.genie).lift : 0
      p.x = start.x + (target.x - start.x) * pull
      const waist = (f.roll ? 42 : 74) * (f.genie ? jakeScale : 1)
      p.y = start.y + (target.y - jump - waist - start.y) * pull
      size *= 1 - t ** 3
    }
    c.drawImage(orbSheet(), phase * 16, 0, 16, 16, p.x - size / 2, p.y - size / 2, size, size)
  }
  c.globalAlpha = 1
}

function arrows(c: Context, project: Project, course: Course, f: Frame, time: number, near: boolean) {
  for (const z of course.volleys) {
    const ahead = z - f.distance
    const inFront = ahead <= 0.65
    if (ahead < -0.5 || ahead > 13 || near !== inFront) continue
    // Alternating shots crossing at head height make the whole row dangerous.
    c.globalAlpha = clamp((13 - ahead) / 4) * clamp((ahead + 0.5) / 0.5)
    for (let i = 0; i < 9; i++) {
      const sign = i % 2 ? 1 : -1
      const lane = sign * (2.85 - ((time * 5 + i * 1.37) % 5.7))
      const p = project(lane, ahead, 2.06 + (i % 3) * 0.84 + 0.14 * Math.sin(i * 4 + z))
      const size = p.scale * 1.75
      c.save()
      c.translate(p.x, p.y)
      c.scale(sign, 1)
      c.rotate(0.14 * Math.sin(z + i * 2.3))
      c.fillStyle = '#ffe9c45c'
      c.fillRect(-size * 0.4, -size * 0.022, size * 1.3, size * 0.045)
      // The right half of the projectile sheet points left.
      c.drawImage(texture('arrow'), 16, 0, 16, 5, -size / 2, (-size * 5) / 32, size, (size * 5) / 16)
      c.restore()
    }
    c.globalAlpha = 1
  }
}

// Use the same gait and jump curve for a runner and its afterimage.
function stride(p: Stride, tick: number, reduced: boolean, genie: boolean) {
  const sample = genie ? genieTick(tick) : tick
  const since = (tick - sample) * actionRate(p.speed)
  let pose: CatPose = 'run',
    phase = ((sample / hz) * (genie ? 2.5 : 2.6)) % 1,
    lift = 0
  if (p.jump) {
    pose = 'jump'
    phase = clamp(1 - (p.jump + since) / jumpTicks)
    lift = 4 * phase * (1 - phase) * (reduced ? 65 : 186)
  } else if (p.roll) {
    pose = 'roll'
    phase = clamp(1 - (p.roll + since) / rollTicks)
  } else if (Math.abs(p.lane - p.x) > 0.02) {
    pose = p.lane < p.x ? 'left' : 'right'
    phase = 1 - Math.min(1, Math.abs(p.lane - p.x))
  }
  return { pose, phase: reduced ? 0.4 : phase, lift }
}

// Keep distant opponents visible. Runners behind the camera slide into
// their lane below the hotbar at the same miniature size for both roles.
function opponent(project: Project, distance: number, p: Stride, size: number, offset = 0) {
  const ahead = p.distance - distance
  const behind = clamp((-ahead - 0.4) / 1.6)
  const point = project(p.x, Math.max(-1.4, Math.min(31, ahead)))
  const scale = (point.scale / project(0, 0).scale) * (1 - behind)
  return {
    x: point.x + (240 + p.x * 108 + offset - point.x) * behind,
    y: point.y + (827 - point.y) * behind,
    height: runnerHeight * (scale * size + 0.15 * behind),
    liftScale: scale + 0.15 * behind,
  }
}

// Composite the pack once so overlapping runners stay translucent.
let pack: Context | undefined
function otherRunners(c: Context, project: Project, f: Frame, reduced: boolean) {
  if (!f.humans?.length) return
  const layer = (pack ??= surface(480, 854))
  layer.clearRect(0, 0, 480, 854)
  f.humans.forEach((human, i, humans) => {
    const offset = (i - (humans.length - 1) / 2) * 14
    const { x, y, height, liftScale } = opponent(project, f.distance, human, 1, offset)
    if (human.recovering) {
      drawCat(layer, x, y, height, 'hurt', reduced ? 0 : clamp(1 - human.recovering / recoveryTicks))
    } else {
      const { pose, phase, lift } = stride(human, f.tick, reduced, false)
      drawCat(layer, x, y - lift * liftScale, height, pose, phase)
    }
  })
  c.save()
  c.globalAlpha = opponentOpacity
  c.drawImage(layer.canvas, 0, 0)
  c.restore()
}

function afterimage(c: Context, project: Project, f: Frame, reduced: boolean) {
  if (!f.trail) return
  const { x, y, height, liftScale } = opponent(project, f.distance, f.trail, jakeScale)
  const { pose, phase, lift } = stride(f.trail, f.tick - trailTicks, reduced, true)
  c.save()
  c.imageSmoothingEnabled = true
  c.globalAlpha = opponentOpacity
  drawJake(c, x, y - lift * liftScale, height, pose, phase)
  c.restore()
}

function runner(
  c: Context,
  project: Project,
  f: Frame,
  time: number,
  ending: number,
  reduced: boolean,
  drop: ReturnType<typeof respawn>,
) {
  const tick = f.genie ? genieTick(f.tick) : f.tick
  const entry = clamp(tick / introTicks)
  const lane = (drop?.x ?? f.x) * (1 - clamp(ending * 2))
  const ahead = drop ? drop.distance - drop.camera.distance : 0
  const p = project(lane, ahead)
  let pose: CatPose = 'run',
    phase = (time * 2.6) % 1
  const x = p.x
  let y = p.y,
    size = runnerHeight * (f.genie ? jakeScale : 1)
  if (entry < 1) {
    if (f.genie) {
      // Jake beckons to the player and turns up the course.
      phase = entry
    } else {
      pose = entry < 0.75 ? 'fish' : 'roll'
      phase = clamp((entry - 0.75) * 4)
      if (!reduced) y += 360 * (1 - clamp((entry - 0.06) * 3))
    }
  } else if (f.won) {
    pose = ending < 3.25 ? 'fish' : 'fall'
    phase = pose === 'fish' ? ending / 2.4 : clamp((ending - 3.25) * 0.85)
    if (!reduced) {
      size *= 1 + clamp(ending / 2) * 0.18
      if (pose === 'fall') {
        y += 195 * phase
        size *= 1 - phase ** 2
      }
    }
  } else if (drop) {
    y = project(lane, ahead, drop.height).y
    size *= p.scale / project(0, 0).scale
    if (drop.hurt) pose = 'hurt'
    else if (f.genie) {
      if (drop.height > 0) {
        pose = 'fall'
        phase = (tick % 30) / 30
      } else phase = 1 - f.recovering / 9
    } else if (drop.height > 0) phase = 0.6 - drop.height * 0.06
  } else if (f.recovering) {
    pose = 'hurt'
  } else {
    const step = stride(f, f.tick, reduced, f.genie)
    pose = step.pose
    phase = step.phase
    y -= step.lift
  }
  if (pose === 'hurt') {
    const elapsed = (f.fall ? f.tick - f.fall.tick : recoveryTicks - f.recovering) - (f.tick - tick)
    phase = reduced ? 0 : elapsed / recoveryTicks
    // A brief kick off the deck leads into the tumble. The pit supplies
    // its own downward motion when the runner misses a jump.
    if (!drop) y -= 34 * Math.sin(Math.PI * clamp(phase / 0.45))
  } else if (reduced) phase = f.genie && entry < 1 ? 0 : f.genie && f.won ? 1 : 0.4
  const shadow = drop?.shadow ?? (Math.abs(y - p.y) < 50 ? 1 : 0)
  if (ending < 3.25 && shadow > 0) {
    c.save()
    c.globalAlpha = shadow
    c.translate(x, p.y - (f.genie ? 12 * jakeScale : 72))
    if (f.genie) c.scale(0.78 * jakeScale, 0.29 * jakeScale)
    else c.scale(0.84, 1.14)
    const shade = c.createRadialGradient(0, 0, 18, 0, 0, 108)
    shade.addColorStop(0, '#180f19aa')
    shade.addColorStop(0.6, '#20152166')
    shade.addColorStop(1, '#21142000')
    c.fillStyle = shade
    c.fillRect(-108, -108, 216, 216)
    c.restore()
  }
  if (drop) {
    c.save()
    c.globalAlpha = drop.alpha
    c.translate(x, y)
    c.scale(1 + drop.compression * 0.5, 1 - drop.compression)
    c.translate(-x, -y)
  }
  const geniePose = entry < 1 ? 'enter' : drop && !drop.hurt && !drop.height ? 'land' : pose
  const drawn =
    size <= 0 || (f.genie ? drawJake(c, x, y, size, geniePose, phase) : drawCat(c, x, y, size, pose, phase))
  if (!drawn) {
    c.fillStyle = '#fff5cf'
    c.strokeStyle = '#6b301c'
    c.lineWidth = 8
    c.beginPath()
    c.arc(x, y - 70, 50, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  if (drop) c.restore()
}

export function describe(f: Frame) {
  const state = f.winner
    ? f.first + ' reached the fish'
    : f.tick < introTicks
      ? 'Starting'
      : f.recovering
        ? f.hit === 'lava'
          ? 'Fell'
          : 'Hit by ' + f.hit
        : f.jump
          ? 'Jumping'
          : f.roll
            ? 'Rolling'
            : 'Running'
  return (
    ['Left', 'Center', 'Right'][f.lane + 1] +
    ' · ' +
    f.xp +
    ' XP · Level ' +
    experience(f.xp).level +
    ' · ' +
    state +
    (f.fall && !f.winner ? (f.recovering <= 18 ? ' · Landing soon' : ' · Respawning') : '')
  )
}

export function draw(
  c: Context,
  course: Course,
  f: Frame,
  reduced: boolean,
  small: boolean,
  clip?: HTMLVideoElement,
) {
  if (!ready()) return
  c.imageSmoothingEnabled = true
  c.setTransform(c.canvas.width / 480, 0, 0, c.canvas.height / 854, 0, 0)
  const ending = f.won ? (f.genie ? genieTick(f.ending) : f.ending) / hz : 0
  const time = reduced ? 0 : f.tick / hz + ending
  // The filmed cutaways contain a ginger cat. Use the animated poses for
  // the Genie through the entrance and fish sequence as well.
  if (clip && !f.genie) {
    if (small) {
      // The host has its own meter. Frame the shot above the filmed phone HUD.
      c.drawImage(clip, 48, 0, 384, 682, 0, 0, 480, 854)
      return
    }
    c.drawImage(clip, 0, 0, 480, 854)
    if (f.won) {
      // Erase the fixed level from the filmed ending and keep the actual score.
      c.drawImage(clip, 223, 684, 4, 19, 227, 684, 28, 19)
      drawXp(c, f.xp)
    }
  } else {
    const drop = respawn(f, reduced)
    const view = drop ? { ...f, ...drop.camera } : f
    const project = drawWorld(c, {
      course,
      distance: view.distance,
      lane: view.x,
      time: f.tick / hz + ending,
      small,
      reduced,
      intro: 1 - clamp(f.tick / introTicks),
      collapse: clamp((ending - 3.25) / 1.4),
    })
    c.imageSmoothingEnabled = false
    treasure(c, project, view.distance, time, ending, f.genie && f.won && !reduced && ending >= 0.2)
    if (!small && view.genie) otherRunners(c, project, view, reduced)
    orbs(c, project, course, view, time, reduced, false)
    arrows(c, project, course, view, time, false)
    drawAnvils(c, project, course, view, reduced, false)
    c.imageSmoothingEnabled = true
    runner(c, project, f, time, ending, reduced, drop)
    // The half-size trail would disappear completely behind a same-lane cat.
    if (!small && !view.genie) afterimage(c, project, view, reduced)
    c.imageSmoothingEnabled = false
    if (!reduced) orbs(c, project, course, view, time, reduced, true)
    drawAnvils(c, project, course, view, reduced, true)
    arrows(c, project, course, view, time, true)
    if (drop && !f.winner) drawMarker(c, drop, project(f.x, f.distance - view.distance), small, f.genie)
    if (!small) hud(c, f, ending)
  }
}
