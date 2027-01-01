import type { Side, Wish } from '../../types'
import { copies, once, penaltyWish, pick, wish } from '../../wishes'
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
  return 5 + 3 * (totalSeats - 3)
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
  flightUpgrade('tailwind', 'Tailwind', 'Fly 25% faster.'),
  flightUpgrade('plummet', 'Fast Fall', 'Gain 25% more gravity while falling.'),
  flightUpgrade('stamina', 'Endurance', 'Fly 25% longer between landings.'),
  wish(
    'common',
    'bullseye',
    ['throw', 'high-iq'],
    'Bullseye',
    'Gain 5 IQ when your thrown berry hits the Queen.',
  ),
  wish('common', 'pitch', ['throw'], 'Fastball', 'Throw berries 25% faster.'),
  wish(
    'rare',
    'impact',
    ['throw', 'knockback'],
    'Heavy Pulp',
    'Your throws knock the Queen back 40% harder.',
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
    ['kick'],
    'Rubber Soles',
    'Your kicked berries bounce 100% harder off the scenery.',
  ),
  wish('common', 'sprint', ['speed'], 'Running Start', 'Run 15% faster, even with a berry.'),
  wish(
    'common',
    'spring',
    ['jump'],
    'Spring Legs',
    'Take off 12% faster when you jump. Hold Jump to climb higher.',
  ),
  wish(
    'legendary',
    'rush',
    ['speed', 'low-iq'],
    'Sugar Rush',
    'Run 50% faster. Lose 5 extra IQ each time you die.',
  ),
  wish(
    'rare',
    'small',
    ['speed'],
    'Fun Size',
    'Shrink by 25% of your original size, down to half. Run 5% faster.',
  ),
]
const queen: Wish[] = [
  wish('common', 'swift', ['speed', 'flight'], 'Royal Express', 'Move 15% faster on foot and in the air.'),
  wish('common', 'wings', ['flight'], 'Long Wings', 'Get 25% more flight time between landings.'),
  wish('common', 'quick', ['dash'], 'Quick Draw', 'Shorten your dash cooldown by 20%.'),
  wish(
    'rare',
    'mines',
    ['dash'],
    'Bomb Run',
    'Drop a bomb on each dash. Each copy adds another bomb that blasts berries away.',
  ),
  once('legendary', 'reach', ['dash'], 'Double Dash', 'Dash twice as far with each strike.'),
  wish('common', 'armor', ['knockback'], 'Royal Jelly', 'Take 25% less knockback from berries.'),
  penaltyWish('rare', 'tax', ['speed'], 'Honey Tax', 'Move 5% faster.'),
]

export function wishes(side: Side, twist?: string) {
  if (side === 'humans') return worker
  return twist === 'grounded' ? queen.filter((w) => w.id !== 'wings') : queen
}

export function build(genie: boolean, ids: readonly string[]): Build {
  const n = (id: string) => copies(ids, id)
  const winged = !genie && ids.includes('flight')
  return {
    speed: genie
      ? 1 + 0.15 * n('swift') + 0.05 * n('tax')
      : 1 + 0.15 * n('sprint') + 0.5 * n('rush') + 0.05 * n('small'),
    jump: genie ? 1 : 1 + 0.12 * n('spring'),
    size: genie ? 1 : Math.max(0.5, 1 - 0.25 * n('small')),
    kickSpeed: genie ? 1 : 1 + n('punt'),
    kickPower: genie ? 1 : 1 + 0.5 * n('boot'),
    kickBounce: genie ? 1 : 1 + n('rubber'),
    throwSpeed: genie ? 1 : 1 + 0.25 * n('pitch'),
    power: genie ? 1 : 1 + 0.4 * n('impact'),
    deathCost: genie ? 0 : 5 * n('rush'),
    hitIq: genie ? 0 : 5 * n('bullseye'),
    flight: genie ? 1 + 0.25 * n('wings') : winged ? 1 + 0.25 * n('stamina') : 0,
    airspeed: winged ? 1 + 0.25 * n('tailwind') : 1,
    fall: winged ? 1 + 0.25 * n('plummet') : 1,
    cooldown: genie ? 0.8 ** n('quick') : 1,
    distance: genie && n('reach') ? 2 : 1,
    bombs: genie ? n('mines') : 0,
    resistance: genie ? 0.75 ** n('armor') : 1,
  }
}
