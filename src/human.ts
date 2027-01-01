import type { CSSProperties } from 'react'
import type { PlayerState } from './types'

export const faces = ['human', 'human-sign', 'human-coaster', 'human-poster'] as const
export type Face = (typeof faces)[number]

export function assignFaces(players: PlayerState[], genie: string) {
  const humans = players.filter((p) => p.id !== genie)
  if (
    humans.every((p) => p.face && faces.includes(p.face)) &&
    new Set(humans.map((p) => p.face)).size === Math.min(humans.length, faces.length)
  )
    return
  const start = players.findIndex((p) => p.id === genie)
  humans.forEach((p, i) => {
    p.face = faces[(start + i) % faces.length]
  })
}

export function faceStyle(face?: Face) {
  if (!face || !faces.includes(face)) return
  return { '--human-icon': 'url("' + import.meta.env.BASE_URL + 'art/' + face + '.webp")' } as CSSProperties
}
