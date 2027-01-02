import { expect, test } from 'vitest'
import { assignFaces, faces } from '../src/human'
import type { PlayerState } from '../src/types'
test('four humans get all four portraits regardless of Genie seat', () => {
  for (let size = 3; size <= 8; size++) {
    const players: PlayerState[] = Array.from({ length: size }, (_, i) => ({
      id: String(i),
      name: String(i),
      iq: 100,
      genieousness: 0,
      hasOrangeHead: false,
      wishIds: [],
    }))
    for (const genie of players) {
      const roster = structuredClone(players)
      assignFaces(roster, genie.id)
      const icons = roster.filter((p) => p.id !== genie.id).map((p) => p.face)
      expect(icons.every((face) => face && face !== 'human-orange' && faces.includes(face))).toBe(true)
      expect(new Set(icons).size).toBe(Math.min(size - 1, 4))
    }
  }
})
