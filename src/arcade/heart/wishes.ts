import { arsenal } from './arsenal'
import { penaltyWish, pick } from '../../wishes'
import type { Game } from '../../types'
const once = (id: string, name: string, text: string) => ({ ...pick(id, name, text), unique: true })

export const wishes: Game['wishes'] = (side) => [
  pick('shield', 'Iron Skin', 'Take 15% less damage.'),
  pick('haste', 'Overdrive', side === 'genie' ? 'Recharge energy 15% faster.' : 'Fire 15% faster.'),
  pick('hybrid', 'Double Beat', 'Deal 7% more damage and take 7% less.'),
  ...(side === 'genie'
    ? [
        penaltyWish('burn', 'Heartburn', 'Deal 7% more damage.'),
        once(
          'goo',
          'Goo Blob',
          'Aim and release for 5 splash damage. The puddle blocks jumps for 3 seconds.',
        ),
        pick('beam', 'Stupifying Laser', 'Every runner your laser hits loses 5 extra IQ.'),
        once('efficient', 'Efficient Laser', 'Halve laser energy cost and base damage.'),
        pick(
          'heated',
          'Heated Shots',
          'After firing the laser, machine gun hits set runners on fire for a short time.',
        ),
        once(
          'rhythm',
          'Slam Rhythm',
          'Slam again within 3 seconds for half cost, then quarter cost. Keep the rhythm to maintain it.',
        ),
        once(
          'pierce',
          'Armor Piercing Rounds',
          'Machine gun bullets ignore 80% of each runner’s damage resistance.',
        ),
        once('reserves', 'Increased Reserves', 'Raise maximum energy to 150.'),
        ...arsenal,
      ]
    : [
        once('dash', 'Shield of Cthulhu', 'Double-tap left or right to dash.'),
        once('helium', 'Helium Sneakers', 'Jump 1.5× as high.'),
        pick(
          'warmth',
          'Human Warmth',
          'Deal 50% more damage while overlapping another runner on the ground.',
        ),
        pick('air', 'Air Cooled AK', 'Deal 25% more damage with shots fired in midair.'),
        pick(
          'stone',
          'Stone Form',
          'Stand still to gain 5% damage every half second, up to 50%. Move or jump to reset.',
        ),
        pick('dumb', 'Dumb Strength', 'Deal (80 − your IQ)% extra damage, with a minimum bonus of 5%.'),
        pick('last', 'Last Laugh', 'Fire a giant final bullet worth 15 shots per copy.'),
        once(
          'chamber',
          'One in the Chamber',
          'Jump with 1–9 rounds left to double damage for the rest of that magazine.',
        ),
        once('saw', 'Sawed Off', 'Carry 10 rounds per magazine. Fire three bullets in a spread per round.'),
        once(
          'muscle',
          'Muscle Memory',
          'Tap Shoot during the gold flash halfway through a reload to finish it.',
        ),
        once(
          'emergency',
          'Emergency Reserves',
          'Taking damage immediately refills your magazine, even during a reload.',
        ),
        pick(
          'belt',
          'Belt Fed',
          'Hold Shoot through each reload for 10 more rounds per copy. Release to reset.',
        ),
        pick(
          'incompetence',
          'Weaponized Incompetence',
          'Every ten shots outside a weak spot launch a homing missile per copy.',
        ),
        pick('education', 'Higher Education', 'Every ten weak-spot hits earn 5 IQ per copy.'),
        once(
          'memory',
          'Photographic Memory',
          'Hit the same weak spot ten times to guide your shots there for 3 seconds.',
        ),
        pick(
          'property',
          'Intellectual Property',
          'Each completed reload fires one extra bullet per 5 IQ per copy.',
        ),
        pick('galaxy', 'Galaxy Brain', 'For every 50 IQ, gain a gun that fires on its own.'),
        once('loans', 'Student Loans', 'Double-tap Shoot during a reload to spend 20 IQ and finish it.'),
        once(
          'coward',
          'Reloading Is for Cowards',
          'Hold Shoot past empty to spend 1 IQ per shot. Release or run out of IQ to reload.',
        ),
        once(
          'lobotomy',
          'Lobotomy',
          'Fire automatically through reloads at half speed. At zero IQ, fire at full speed.',
        ),
        once(
          'ignorance',
          'Ignorance Is Bliss',
          'Jump out of goo at any IQ. Below 50 IQ, jump again in midair.',
        ),
        once(
          'monkey',
          'Monkey See, Monkey Do',
          'A teammate jumping refreshes a midair jump. If smarter, they also load a shotgun blast for your next jump.',
        ),
        once('mind', 'Mind Over Matter', 'Double-tap Jump to spend 5 IQ and hover for two seconds.'),
        pick(
          'pogo',
          'Pogo Stick',
          'Fire a spread when you land. Land on a shockwave to bounce and fire a double spread.',
        ),
        once(
          'lava',
          'The Floor Is Lava',
          'Each consecutive jump adds a bullet per shot, up to two. Stay grounded for one second to reset.',
        ),
        once('diving', 'Diving Board', 'Jump while moving to leap forward and leave a trail of shots.'),
        once('wall', 'Ricochet', 'Shots from either wall bounce toward the nearest weak spot.'),
        pick('running', 'Running Start', 'Run in one direction to charge a shotgun blast. Reverse to fire.'),
        pick(
          'enjoy',
          'Goo Enjoyer',
          'Stand still to charge a cannon. Move to fire. Goo charges it five times faster.',
        ),
        pick(
          'brain',
          'Brain Damage',
          'When hurt, fire 10 bullets. Fire 30 instead if the hit also costs IQ.',
        ),
        once(
          'room',
          'Room Temperature IQ',
          'Stand still to spend 5 IQ per second on a side gun, up to six. Moving drops them.',
        ),
        pick('calculated', 'Calculated Risk', 'Clear a wave or escape a laser after lock-on to earn 10 IQ.'),
        pick(
          'potato',
          'Hot Potato',
          'Empty your gun to launch an explosive magazine for 12 damage. Hit a winding-up fist to interrupt it.',
        ),
        pick(
          'recycle',
          'Recycling',
          'Walk over a discarded magazine to load 15 rounds immediately. Includes your own.',
        ),
        pick(
          'reverse',
          'Reverse Engineering',
          'Start reloading to fire 5 homing rounds. Absorb machine gun fire during reloads and return it as homing rounds.',
        ),
        pick('overtime', 'Overtime', 'Finish reloading to leave a gun firing one magazine from that spot.'),
        pick(
          'afterimage',
          'Afterimage',
          'Reverse direction to leave a copy shooting for 2 seconds. Dashes leave an extra copy. 2s cooldown per effect.',
        ),
        pick(
          'bravery',
          'Bravery',
          'Charge inside a slam or locked beam warning. Escape before impact to return a laser worth 60 damage per second charged.',
        ),
        pick(
          'quake',
          'Seismic Activity',
          'Land to send a shockwave in each direction. Each wall hit deals 6 damage.',
        ),
        once(
          'squad',
          'Firing Squad',
          'Overlap another firing human to turn your gun into a continuous double-damage laser.',
        ),
        pick(
          'cover',
          'Cover Me!',
          'Beside a reloading teammate, fire a second stream and reflect machine gun fire.',
        ),
        once(
          'leap',
          'Leapfrog',
          'Jump off another human for 50% extra height and leave a copy shooting for 2 seconds.',
        ),
        once(
          'union',
          'Unionize',
          'Stay together 3 seconds to share a shield. The next hit to either player breaks it.',
        ),
        pick(
          'space',
          'Personal Space',
          'Run through a teammate to detonate 15 damage. Each pair recharges in 2 seconds.',
        ),
        pick(
          'peer',
          'Peer Review',
          'Hit opposite eyes within 0.2 seconds of a teammate to repeat both shots. Sync on the exposed heart instead once it opens.',
        ),
        pick(
          'blood',
          'Blood Transfusion',
          'Overlap to equalize health by 5 HP per second. While equal, both fire an extra bullet per shot.',
        ),
        pick(
          'nepotism',
          'Nepotism',
          'Copy teammates’ IQ gains. Every 20 IQ copied launches a homing missile. Copies cannot be copied.',
        ),
        once(
          'donor',
          'Organ Donor',
          'Inherit one wish when a teammate dies. On death, give your original wishes to the nearest survivor for this round.',
        ),
        pick('witness', 'Witness Me', 'On death, crash into the Genie for 30% of your damage this round.'),
        pick(
          'martyr',
          'Martyr Complex',
          'When hurt, fire 5 homing rounds and protect teammates within 250 pixels for 1 second.',
        ),
        pick(
          'glass',
          'Glass Cannon',
          'Bank a bullet per weak spot hit. Start reloading to fire the reserve. Taking damage destroys it.',
        ),
        pick(
          'adrenaline',
          'Adrenaline Junkie',
          'Escape a locked laser, slam or wave. Your next shot echoes the attack against the Genie.',
        ),
        pick(
          'mad',
          'Mutually Assured Destruction',
          'When hit, explode for 2 damage per unspent round and reload. Triple the damage on death.',
        ),
        once(
          'insurance',
          'Life Insurance',
          'Survive lethal damage for 5 seconds with invulnerability and unlimited ammo. Then die.',
        ),
        pick(
          'flight',
          'Fight or Flight',
          'Below half health, jump to fire 10 bullets. Below a quarter, jumping also refills your gun.',
        ),
        once(
          'nakama',
          'My Nakama',
          'Choose a teammate. Whenever either of you finishes reloading, the other finishes too.',
        ),
        pick('jump', 'Hurdle Scholar', 'Earn 5 IQ the first time you jump a shockwave each round.'),
      ]),
]
