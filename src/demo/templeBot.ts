import { createCourse, type Course } from '../arcade/temple/course'
import { actionRate, type Frame, type Swipe } from '../arcade/temple/match'

// The seed identifies the same read-only terrain for every rival.
let cached: { seed: number; course: Course } | undefined

// Look ahead in seconds so gathering XP doesn't make the bot jump too late.
export function templeMove(f: Frame, seat: number, seq: number) {
  if (f.winner || !f.distance || f.recovering) return
  if (cached?.seed !== f.seed) cached = { seed: f.seed, course: createCourse(f.seed) }
  const { gaps, orbs, volleys } = cached.course
  const at = (seconds: number) => f.distance + (f.speed * seconds) / actionRate(f.speed)
  const move = (swipe: Swipe) => ({ epoch: f.epoch, seq, swipe })
  // Stagger a few misses per rival and course. A missed obstacle stays missed
  // even when several bot decisions happen within its reaction window.
  // Each bot misses one jump and three rolls.
  const miss = (n: number, period: number) => (n + seat + f.seed) % period === 0
  if (!f.jump && !f.roll) {
    if (f.anvil && f.anvil.lane === f.lane && f.anvil.impact > f.tick && f.anvil.impact - f.tick < 16)
      return move('down')
    const gap = gaps.findIndex((z) => z >= f.distance && z <= at(0.26))
    if (gap >= 0 && !miss(gap, gaps.length)) return move('up')
    const volley = volleys.findIndex((z) => z >= f.distance && z <= at(0.34))
    if (volley >= 0 && !miss(volley + 2, 5)) return move('down')
  }
  // Stay on the current plank until a swipe would land on solid ground.
  const row = Math.round(at(0.08))
  const orb = orbs.find(({ z }) => z >= at(0.15))
  if (!orb) return
  const target = Math.round(orb.lane)
  if (!cached.course.jumpAt(row) && !cached.course.floorAt(row, target)) return
  if (target !== f.lane) return move(target < f.lane ? 'left' : 'right')
}
