import type { Side, Wish } from '../../types'
import { copies, once, pick, wish } from '../../wishes'
import type { Build } from './types'

export const twists = [
  pick('classic', 'Classic', 'Carry or throw berries into the hive.'),
  pick('pinball', 'Pinball', 'Loose berries bounce twice as hard off the scenery.'),
  pick('heavy', 'Heavy Air', 'Gravity pulls 12% harder. Hold Jump to reach the high ledges.'),
  pick('bombs', 'Bombs Away', 'Every dash drops an extra bomb that scatters loose berries.'),
  pick('overdrive', 'Overdrive', 'Dash and throw cooldowns are one third shorter.'),
  pick(
    'grounded',
    'Grounded',
    'The Queen cannot fly. She runs and jumps at double speed and dashes horizontally.',
  ),
]

export function twistRules(id: string) {
  return {
    grounded: id === 'grounded',
    bounce: id === 'pinball' ? 0.8 : 0.4,
    gravity: id === 'heavy' ? 1.12 : 1,
    bombs: Number(id === 'bombs'),
    cooldown: id === 'overdrive' ? 2 / 3 : 1,
  }
}

export function respawnSeconds(totalSeats: number) {
  return 7 + (23 * (totalSeats - 3)) / 5
}

export function respawnTicks(totalSeats: number, hz: number) {
  return Math.round(respawnSeconds(totalSeats) * hz)
}

function flightUpgrade(id: string, name: string, text: string): Wish {
  return { ...wish('common', id, ['flight'], name, text), requires: { wishes: ['flight'] } }
}

const worker: Wish[] = [
  once(
    'legendary',
    'flight',
    ['flight'],
    'Worker Wings',
    'Drag up to fly for 3 seconds. Land to refill. Tap the right half to throw.',
  ),
  flightUpgrade('tailwind', 'Tailwind', 'Fly 50% faster.'),
  flightUpgrade('plummet', 'Fast Fall', 'Fall 50% faster.'),
  flightUpgrade('stamina', 'Endurance', 'Fly 0.5 seconds longer. Three copies give +50% flight time.'),
  wish(
    'common',
    'bullseye',
    ['throw', 'high-iq'],
    'Bullseye',
    'Gain 5 IQ when your thrown berry hits the Queen.',
  ),
  wish('common', 'pitch', ['throw'], 'Fastball', 'Throw berries 50% faster.'),
  wish(
    'common',
    'bouncy',
    ['throw', 'bounce'],
    'Bouncy Balls',
    'Your thrown berries bounce 100% harder off the scenery.',
  ),
  wish(
    'rare',
    'impact',
    ['throw', 'knockback'],
    'Heavy Pulp',
    'Your throws knock the Queen back 50% farther.',
  ),
  wish('rare', 'punt', ['kick'], 'Power Punt', 'Kick loose berries 100% faster while carrying a berry.'),
  wish(
    'common',
    'boot',
    ['kick', 'knockback'],
    'Heavy Boots',
    'Your kicked berries knock the Queen back 50% harder.',
  ),
  wish(
    'common',
    'rubber',
    ['kick', 'bounce'],
    'Rubber Soles',
    'Your kicked berries bounce 100% harder off the scenery.',
  ),
  wish('common', 'sprint', ['speed'], 'Running Start', 'Run 25% faster.'),
  wish('common', 'spring', ['jump'], 'Spring Legs', 'Jump 50% higher.'),
  wish(
    'legendary',
    'rush',
    ['speed', 'low-iq'],
    'Sugar Rush',
    'Run 50% faster. Lose 5 extra IQ each time you die.',
  ),
  once('rare', 'small', ['size'], 'Fun Size', 'Shrink by 25%.'),
]
const queen: Wish[] = [
  wish('common', 'swift', ['speed'], 'Royal Express', 'Move +50% faster.'),
  wish('common', 'quick', ['dash'], 'Quick Draw', 'Shorten your dash cooldown by 30%.'),
  wish(
    'rare',
    'mines',
    ['dash'],
    'Bomb Run',
    'Drop a large bomb on each dash. Each copy adds another bomb that blasts berries away.',
  ),
  once('legendary', 'reach', ['dash'], 'Double Dash', 'Dash twice as far with each strike.'),
  wish('common', 'armor', ['knockback'], 'Royal Jelly', 'Take 50% less knockback from berries.'),
  wish('rare', 'tax', ['low-iq'], 'Brain Dowery', 'Workers lose 5 extra IQ each time they die.'),
  wish('rare', 'size', ['size'], 'Queen Size', 'Grow 25% larger.'),
  wish(
    'rare',
    'orbit',
    ['control'],
    'Black Hole',
    'Pull nearby Workers and berries toward you. Each copy extends the range.',
  ),
  once(
    'legendary',
    'fireball',
    ['dash', 'throw'],
    'Fireball',
    'Dash through a loose berry to launch it. It knocks out the first unshielded Worker it hits.',
  ),
  wish('rare', 'charge', ['dash'], 'Extra Dash', 'Gain 1 extra dash charge. Charges refill one at a time.'),
]

export function wishes(side: Side) {
  return side === 'humans' ? worker : queen
}

export function build(genie: boolean, ids: readonly string[]): Build {
  const n = (id: string) => copies(ids, id)
  const winged = !genie && ids.includes('flight')
  return {
    speed: genie ? 1 + 0.5 * n('swift') : 1 + 0.25 * n('sprint') + 0.5 * n('rush'),
    jump: genie ? 1 : 1 + 0.5 * n('spring'),
    size: genie ? 1 + 0.25 * n('size') : ids.includes('small') ? 0.75 : 1,
    kickSpeed: genie ? 1 : 1 + n('punt'),
    kickPower: genie ? 1 : 1 + 0.5 * n('boot'),
    kickBounce: genie ? 1 : 1 + n('rubber'),
    throwSpeed: genie ? 1 : 1 + 0.5 * n('pitch'),
    throwBounce: genie ? 1 : 1 + n('bouncy'),
    power: genie ? 1 : 1 + 0.5 * n('impact'),
    deathCost: 5 * n(genie ? 'tax' : 'rush'),
    hitIq: genie ? 0 : 5 * n('bullseye'),
    flight: winged ? 1 + n('stamina') / 6 : 0,
    airspeed: winged ? 1 + 0.5 * n('tailwind') : 1,
    fall: winged ? 1 + 0.5 * n('plummet') : 1,
    cooldown: genie ? 0.7 ** n('quick') : 1,
    distance: genie && n('reach') ? 2 : 1,
    bombs: genie ? n('mines') : 0,
    resistance: genie ? 0.5 ** n('armor') : 1,
    charges: genie ? 1 + n('charge') : 0,
    orbit: genie && n('orbit') ? 3 + 2 * n('orbit') : 0,
    fireball: genie && ids.includes('fireball'),
  }
}
