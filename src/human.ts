import type { CSSProperties } from 'react'
import type { PlayerState } from './types'

export const faces = ['human', 'human-sign', 'human-coaster', 'human-poster'] as const
export const portraits = [...faces, 'human-orange'] as const
export type Face = (typeof portraits)[number]

// Keep the assigned Steeplechase print for the next reign.
export function visibleFace(player: PlayerState) {
  return player.hasOrangeHead ? 'human-orange' : player.face
}

export function assignFaces(players: PlayerState[], genie: string) {
  const humans = players.filter((p) => p.id !== genie)
  if (
    humans.every((p) => p.face && p.face !== 'human-orange' && faces.includes(p.face)) &&
    new Set(humans.map((p) => p.face)).size === Math.min(humans.length, faces.length)
  )
    return
  const start = genie ? players.findIndex((p) => p.id === genie) : 0
  humans.forEach((p, i) => {
    p.face = faces[(start + i) % faces.length]
  })
}

export function faceStyle(face?: Face) {
  if (!face || !portraits.includes(face)) return
  return {
    '--human-icon': 'url("' + import.meta.env.BASE_URL + 'assets/sprites/art/' + face + '.webp")',
  } as CSSProperties
}
