import { expect, it } from 'vitest'
import defaults from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import { wheelPose } from '../src/wheel'

const ids = Object.keys(games)
const step = 360 / ids.length
const ms = defaults.wheel.spinSeconds * 1000

it('slows through the last few pegs before resting on each upright label', () => {
  expect(ms).toBe(12000)
  for (const winner of ids.keys()) {
    const pose = (seconds: number) => wheelPose((seconds * 1000) / ms, step, winner, ms)
    const end = pose(12)
    expect((end.angle + step * (winner + 0.5)) % 360).toBeCloseTo(0)
    expect(end.kick).toBe(0)
    expect(pose(11.6)).toEqual(end)
    expect(end.angle - pose(8).angle).toBeGreaterThan(step * 1.5)
    expect(end.angle - pose(9).angle).toBeGreaterThan(step / 2)
    expect(end.angle - pose(10).angle).toBeLessThan(step / 2)
    let speed = Infinity
    for (let second = 1; second <= 12; second++) {
      const travel = pose(second).angle - pose(second - 1).angle
      expect(travel).toBeGreaterThan(0)
      expect(travel).toBeLessThan(speed)
      speed = travel
    }
  }
})

it.each([6000, ms])('flicks the hand once for each passing peg over %i ms', (duration) => {
  const pose = (time: number) => wheelPose(time / duration, step, 4, duration)
  const hits = []
  let previous = pose(0)
  for (let time = 1; time <= duration; time++) {
    const current = pose(time)
    if (previous.kick > -6 && current.kick <= -6) hits.push(current.angle)
    previous = current
  }
  expect(hits).toHaveLength(Math.floor(pose(duration).angle / step))
  hits.forEach((angle, i) => expect(Math.abs(angle - (i + 1) * step)).toBeLessThan(1.1))
})
