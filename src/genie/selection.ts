import type { Snapshot } from '../messages'
import { springCSS } from './spring'
import type { CSSProperties } from 'react'

export const masks = {
  tiki: 'Tiki',
  drama: 'Drama',
  oni: 'Japanese Oni',
  bejeweled: 'Bejeweled',
  plague: 'Plague Doctor',
  cat: 'Cat',
  majora: 'Majora’s Mask',
  bat: 'Batman',
}
export type Mask = keyof typeof masks
export const defaultMask: Mask = 'bejeweled'
export function genieFinish() {
  return new URLSearchParams(location.search).get('genie') === 'amber' ? 'amber' : 'opal'
}

export function isMask(value: unknown): value is Mask {
  return typeof value === 'string' && Object.hasOwn(masks, value)
}

export function portrait(mask: Mask = defaultMask, pose = 'genie') {
  const folder = mask === defaultMask ? '' : 'masks/' + mask + '/'
  return import.meta.env.BASE_URL + 'art/' + folder + pose + '.webp'
}

export type Mood = 'comedy' | 'tragedy' | 'preview'

// Only public information drives the expression. A new Genie always takes
// the stage smiling, even if the previous Genie lost the deciding round.
export function moodOf(game?: Pick<Snapshot, 'phase' | 'winner'>): Mood {
  if (!game) return 'preview'
  switch (game.phase) {
    case 'showdownReady':
    case 'showdown':
      return 'tragedy'
    case 'wish':
    case 'partner':
    case 'vote':
    case 'reveal':
      return game.winner === 'humans' ? 'tragedy' : 'comedy'
    default:
      return 'comedy'
  }
}

// Small scores and game pieces inherit the same mask as the animated portrait.
export function maskStyle(mask: Mask = defaultMask, mood: Mood = 'preview') {
  const pose = mask === 'drama' && mood === 'tragedy' ? 'tragedy' : 'genie'
  return {
    '--genie-spring': springCSS,
    '--genie-icon': 'url("' + portrait(mask, pose) + '")',
    '--genie-hat': 'url("' + portrait(mask, 'hat') + '")',
    '--genie-rider': 'url("' + portrait(mask, 'genieHorse') + '")',
    '--genie-throw': 'url("' + portrait(mask, 'throw') + '")',
    '--genie-hand': 'url("' + portrait(mask, 'hand') + '")',
    '--genie-point': 'url("' + portrait(mask, 'point') + '")',
    '--genie-keycard': 'url("' + portrait(mask, 'keycard') + '")',
    '--genie-glove': 'url("' + portrait(mask, 'glove') + '")',
    '--genie-chess': 'url("' + portrait(mask, 'chess') + '")',
    '--genie-glass': 'url("' + portrait(mask, 'glass') + '")',
    '--genie-boxer': 'url("' + portrait(mask, 'boxer') + '")',
  } as CSSProperties
}
