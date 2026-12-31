import type { CSSProperties } from 'react'

export const masks = {
  tiki: 'Tiki',
  drama: 'Drama',
  oni: 'Japanese Oni',
  bejeweled: 'Bejeweled',
  plague: 'Plague Doctor',
  cat: 'Cat',
  moth: 'Luna Moth',
  bat: 'Night Bat',
}
export type Mask = keyof typeof masks
export const defaultMask: Mask = 'bejeweled'
export function isMask(value: unknown): value is Mask {
  return typeof value === 'string' && Object.hasOwn(masks, value)
}

export function portrait(mask: Mask = defaultMask, pose = 'genie') {
  const folder = mask === defaultMask ? '' : 'masks/' + mask + '/'
  return import.meta.env.BASE_URL + 'art/' + folder + pose + '.webp'
}

// Small scores and game pieces inherit the same mask as the animated portrait.
export function maskStyle(mask: Mask = defaultMask) {
  return {
    '--genie-icon': 'url("' + portrait(mask) + '")',
    '--genie-rider': 'url("' + portrait(mask, 'genieHorse') + '")',
    '--genie-boxer': 'url("' + portrait(mask, 'boxer') + '")',
  } as CSSProperties
}
