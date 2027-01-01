import { expect, it } from 'vitest'
import { iqSounds } from '../src/iqAudio'
import { rollMs, shownIq } from '../src/iqRecap'

function sounds(...deltas: number[]) {
  const cues = iqSounds(deltas.map((delta) => ({ delta })))
  return Object.fromEntries([...cues].map(([url, starts]) => [url.split('/').pop(), [...starts]]))
}

it('plays one strike per point through five and one burst above five, sharing coincident sounds', () => {
  expect(sounds(0)).toEqual({})
  expect(sounds(1)).toEqual({ 'multihit-high-1.webm': [0] })
  expect(sounds(0, 2, 5, 6, 30)).toEqual({
    'multihit-high-1.webm': [0, 150, 300, 450, 600],
    'multihit-high-2.webm': [0],
  })
  expect(sounds(-5, -5, -1, -6, -30)).toEqual({
    'multihit-low-1.webm': [0, 150, 300, 450, 600],
    'multihit-low-2.webm': [0],
  })
})

it('advances the lamps only on the matching strikes, finishing within the signed readout', () => {
  for (const sign of [-1, 1]) {
    for (const points of [1, 2, 3, 4, 5, 6, 8, 30, 105]) {
      const delta = sign * points
      const player = { current: 120 + delta, delta }
      const steps = []
      let last = 120
      for (let ms = 0; ms < rollMs; ms += 50) {
        const value = shownIq(player, ms / rollMs)
        if (value === last) continue
        expect((value - last) * sign).toBeGreaterThan(0)
        steps.push(ms)
        last = value
      }
      expect(steps).toEqual(points <= 5 ? [0, 150, 300, 450, 600].slice(0, points) : [0, 50, 150, 300, 450])
      expect(last).toBe(player.current)
    }
  }
})
