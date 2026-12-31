import { drawAnvils } from './anvil'
import { drawCat, loadCat, type CatPose } from './cat'
import { finish, type Course } from './course'
import { drawWorld } from './world'
import { experience, hz, introTicks, jumpTicks, recoveryTicks, rollTicks, type Frame } from './match'

const clamp = (value: number) => Math.max(0, Math.min(1, value))
type Project = ReturnType<typeof drawWorld>
type Context = CanvasRenderingContext2D
let items: HTMLImageElement
export function preload() {
  loadCat()
  if (items) return
  items = new Image()
  items.src = import.meta.env.BASE_URL + 'temple/items.png'
}

function sprite(
  ctx: Context,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w = sw,
  h = sh,
) {
  if (items.naturalWidth) ctx.drawImage(items, sx, sy, sw, sh, x, y, w, h)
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
  sprite(c, 0, 40, 324, 10, x, y)
  // The clip shows 14 lit segments. Repeat the middle of that strip so the
  // segment dividers stay aligned with the empty track as it fills.
  const fill = Math.floor(324 * progress)
  const first = Math.min(fill, 216)
  if (first) sprite(c, 0, 52, first, 10, x, y)
  if (fill > first) sprite(c, 36, 52, fill - first, 10, x + first, y)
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
function hud(c: Context, f: Frame, ending: number) {
  sprite(c, 0, 0, 145, 17, 78, 684)
  const hearts = Math.round(clamp((ending - 1.05) / 1.25) * 144)
  if (hearts) sprite(c, 0, 20, hearts, 17, 78, 684)
  sprite(c, 179, 0, 145, 17, 257, 684)
  drawXp(c, f.xp)
  sprite(c, 0, 66, 324, 42, 78, 713)
}

function treasure(c: Context, project: Project, distance: number, time: number, ending: number) {
  if (finish - distance > 46 || ending > 3.2) return
  const p = project(0, finish - distance)
  const w = p.scale * 1.44
  c.fillStyle = '#c57a11'
  c.fillRect(p.x - w / 2, p.y - w * 0.31, w, w * 0.68)
  c.fillStyle = '#ffeb4c'
  c.fillRect(p.x - w / 2, p.y - w * 0.35, w, w * 0.66)
  const beam = c.createLinearGradient(p.x - w * 0.6, 0, p.x + w * 0.6, 0)
  beam.addColorStop(0, '#ffd56700')
  beam.addColorStop(0.5, '#ffdd8866')
  beam.addColorStop(1, '#ffd56700')
  c.fillStyle = beam
  c.fillRect(p.x - w * 0.6, 0, 1.2 * w, p.y)
  const bite = clamp((ending - 1.1) * 1.8)
  const size = w * 1.2 * (1 - bite)
  if (size > 0) {
    c.save()
    c.translate(p.x, p.y - w * (1.07 + 0.06 * Math.sin(time * 5)))
    c.rotate(0.25 * Math.sin(time * 4))
    sprite(c, 0, 112, 190, 196, -size * 0.5, -size * 0.5, size, size)
    c.restore()
  }
}

function trail(c: Context, project: Project, course: Course, f: Frame, time: number) {
  // Each visible orb is one XP. Let the line arc over a jump.
  for (let i = Math.min(course.orbs.length - 1, Math.floor(f.distance + 31) - 1); i >= 0; i--) {
    const { z, lane } = course.orbs[i]
    const ahead = z - f.distance
    if (ahead <= 0) break
    const lift = course.jumpAt(z) ? 1.13 : course.jumpAt(z - 1) || course.jumpAt(z + 1) ? 0.55 : 0
    const p = project(lane, ahead, 0.68 + lift + 0.08 * Math.sin(i * 2 + time * 6))
    const size = p.scale * 0.47
    const color = Math.floor(i * 1.72 + time * 2.1) % 3
    const d = [36, 26, 34][color]
    c.globalAlpha = clamp((31 - ahead) / 12)
    if (items.naturalWidth) {
      sprite(c, 204 + 50 * color, 181, d, d, p.x - size / 2, p.y - size / 2, size, size)
    } else {
      c.fillStyle = '#a6ea17'
      c.fillRect(p.x - size / 2, p.y - size / 2, size, size)
    }
  }
  c.globalAlpha = 1
}

function arrows(c: Context, project: Project, course: Course, f: Frame, time: number, near: boolean) {
  for (const z of course.volleys) {
    const ahead = z - f.distance
    const inFront = ahead <= 0.65
    if (ahead < -2 || ahead > 13 || near !== inFront) continue
    // Alternating shots crossing at head height make the whole row dangerous.
    c.globalAlpha = clamp((13 - ahead) / 4) * clamp((ahead + 2) / 1.2)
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
      if (items.naturalWidth) sprite(c, 200, 112, 141, 56, -size / 2, -size * 0.2, size, size * 0.4)
      else {
        c.fillStyle = 'white'
        c.fillRect(-size / 2, -size * 0.05, size, size * 0.1)
      }
      c.restore()
    }
    c.globalAlpha = 1
  }
}

function cat(c: Context, project: Project, f: Frame, time: number, ending: number, reduced: boolean) {
  const entry = clamp(f.tick / introTicks)
  const p = project(f.x * (1 - clamp(ending * 2)), 0)
  let pose: CatPose = 'run',
    phase = (time * 2.6) % 1
  let x = p.x
  let y = p.y,
    size = 298
  if (entry < 1) {
    pose = entry < 0.75 ? 'fish' : 'roll'
    phase = clamp((entry - 0.75) * 4)
    if (!reduced) y += 360 * (1 - clamp((entry - 0.06) * 3))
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
  } else if (f.recovering) {
    phase = 1 - f.recovering / recoveryTicks
    pose = f.hit === 'lava' ? 'fall' : 'jump'
    if (!reduced) {
      if (pose === 'fall') {
        size *= 1 - 0.7 * Math.sin(Math.PI * phase)
        y += 50 * Math.sin(Math.PI * phase)
      } else {
        // Recoil, bounce back onto the deck, then regain footing.
        const recoil = Math.sin(Math.min(1, phase * 1.4) * Math.PI)
        x += 25 * Math.sin(phase * Math.PI * 5) * (1 - phase)
        y -= 70 * recoil
        size *= 1 - 0.34 * Math.max(0, 1 - phase * 5)
      }
    }
  } else if (f.jump) {
    pose = 'jump'
    phase = 1 - f.jump / jumpTicks
    y -= 4 * phase * (1 - phase) * (reduced ? 65 : 186)
  } else if (f.roll) {
    pose = 'roll'
    phase = 1 - f.roll / rollTicks
  } else if (Math.abs(f.lane - f.x) > 0.02) {
    pose = f.lane < f.x ? 'left' : 'right'
    phase = 1 - Math.min(1, Math.abs(f.lane - f.x))
  }
  if (!f.recovering && ending < 3.25 && Math.abs(y - p.y) < 50) {
    c.save()
    c.translate(x, p.y - 72)
    c.scale(0.84, 1.14)
    const shade = c.createRadialGradient(0, 0, 18, 0, 0, 108)
    shade.addColorStop(0, '#180f19aa')
    shade.addColorStop(0.6, '#20152166')
    shade.addColorStop(1, '#21142000')
    c.fillStyle = shade
    c.fillRect(-108, -108, 216, 216)
    c.restore()
  }
  if (size > 0 && !drawCat(c, x, y, size, pose, reduced ? 0.4 : phase)) {
    c.fillStyle = '#fff5cf'
    c.strokeStyle = '#6b301c'
    c.lineWidth = 8
    c.beginPath()
    c.arc(x, y - 70, 50, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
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
    state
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
  c.setTransform(c.canvas.width / 480, 0, 0, c.canvas.height / 854, 0, 0)
  const ending = f.won ? f.ending / hz : 0
  const time = reduced ? 0 : f.tick / hz + ending
  if (clip) {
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
    const project = drawWorld(c, {
      course,
      distance: f.distance,
      lane: f.x,
      time: f.tick / hz + ending,
      small,
      reduced,
      intro: 1 - clamp(f.tick / introTicks),
      collapse: clamp((ending - 3.25) / 1.4),
    })
    treasure(c, project, f.distance, time, ending)
    trail(c, project, course, f, time)
    arrows(c, project, course, f, time, false)
    drawAnvils(c, project, course, f, reduced, false)
    cat(c, project, f, time, ending, reduced)
    drawAnvils(c, project, course, f, reduced, true)
    arrows(c, project, course, f, time, true)
    if (f.recovering) {
      const p = project(f.x, 0)
      const age = 1 - f.recovering / recoveryTicks
      c.save()
      c.globalAlpha = 1 - age * age
      c.translate(p.x, p.y - 205)
      for (let i = 0; i < 8; i++) {
        c.rotate(Math.PI / 4)
        const r = reduced ? 72 : 58 + age * 102
        c.fillStyle = '#ff5420'
        c.fillRect(-7, r, 14, 32)
        c.fillStyle = '#fff5bf'
        c.fillRect(-4, r, 8, 25)
      }
      c.restore()
      c.fillStyle = 'rgba(196,34,0,' + (0.35 * f.recovering) / recoveryTicks + ')'
      c.fillRect(0, 0, 480, 854)
    }
    if (!small) hud(c, f, ending)
  }
}
