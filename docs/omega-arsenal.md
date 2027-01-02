# Omega Genie arsenal

Open `/?demo=omega-arsenal`, press **I'm ready** and wait for the runners to settle under the eyes. Choose **Mirror World** under **Special** and tap **Cast**. Watch the two reflected faces and the pointing hands. Either runner can break the swap.

This demo gives the Genie all 46 unique wishes below and Goo Blob. It starts with 100 energy, regenerates 40 per second and uses 8,000 base Genie HP and 500 runner HP so there's time to experiment. Normal rooms use the [game options](../spec/big-orange-heads-options.json) and award wishes between rounds. Mirror World, Friendly Fire and Resurrection require at least two human players to appear.

## Controls

Each weapon selector shows learned variants and **Original**. The first listed variant starts equipped. Change the selection between attacks. Existing upgrades like Efficient Laser still apply. The Genie can have one special active alongside weapon attacks, except during Red Light, Green Light.

Hold and drag, then release to aim a special. For The Claw and Possession, press and drag Cast again after catching someone. Keyboard controls are **Q** and **E** for slams, **Space** for laser, **F** for gun, **G** for goo and **R** for Cast. Use the arrow keys while aiming.

## Weapon playtest defaults

Lasers cost 100 energy and deal 75 base damage. Hold for 0.3 seconds, then release for a 0.4-second warning unless the variant says otherwise.

| Laser | Tier | Effect |
| --- | --- | --- |
| Sweeping Judgment | Rare | Keep holding to steer a 2-second sweep. Each runner takes 65% damage at most once. |
| Prism | Common | Three beams at 42% width land 420 units apart. |
| Afterimage | Rare | The same strike repeats after 2 seconds with a fresh warning. |
| Laser Guillotine | Common | Drag vertically to set the height of a horizontal beam. The warning lasts 0.85 seconds. |
| Divine Patience | Rare | After charging, spend up to 12 extra energy per second. Each 12 adds 35% width and damage. The shot cost stays reserved. |
| Orbital Strike | Common | The beam falls vertically from the ceiling. |
| Negative Space | Legendary | A 2-second warning shows a safe opening at least 320 units wide. Its center stays within reach of both edges. The rest of the field takes half damage. |

Slams cost 20 energy. A normal fist deals 40 damage and a wave deals 20. Watch the hands to time a dodge.

| Slam | Tier | Effect |
| --- | --- | --- |
| Clap | Common | Both hands pull back for 0.85 seconds and sweep inward over 0.52 seconds. Jump over them or take 20 damage once. |
| Earthquake | Rare | Three waves, one second apart, run at 100%, 115% and 130% speed. |
| Backhand | Common | One hand uses the same wind-up as Clap and sweeps to the center for 40 damage and a shove. Jump over the glove. |
| Sticky Fingers | Common | A planted hand blocks movement and gunfire for 3 seconds. |
| Newton’s Cradle | Common | The wave bounces once and can hit again on its return. |
| Feint | Common | Hold the raised hand for up to 2 seconds. Release to finish the drop. |
| Double Jeopardy | Rare | The other hand slams a second later at no extra cost. |
| The People’s Elbow | Legendary | Aim automatically at the largest cluster and send waves both ways. |

The machine gun normally spends 4 energy per bullet and deals 5 damage.

| Gun | Tier | Effect |
| --- | --- | --- |
| Shotgun Wedding | Common | Fire five pellets every half second for 12 energy per volley. Each pellet deals 80% damage. |
| Heat Seeking | Rare | Bullets start curving toward the nearest runner halfway down. |
| Bullet Hell | Rare | Each shot sends three sparks in a rotating pattern at 48% speed. |
| Rubber Bullets | Common | Bounce off the walls or floor twice. |
| Delayed Gratification | Common | Aim while firing to arrange suspended bullets. Release or run low on energy to launch them. |
| Friendly Fire | Legendary | For 2 seconds after a hit, the runner shoots a 6-damage round at a teammate every half second. |
| Suppressing Fire | Common | Smoke trails identify rounds that travel at 47% speed, deal 35% damage and push on contact. Dodge the projectile to avoid the push. |
| Metronome | Common | Every tenth shot grows, slows to 42% speed and deals eight times the damage. |

## Specials and passive

Most specials have a 0.9-second wind-up. Watch the hands, gusts and reflections on the stage. The affected phones give escape cues. Jump during the warning to avoid a grab, pull, lift, gust, swap or rewind. A prompt jump counts even if the runner lands before the warning ends. A runner can also evade a targeted grab by moving more than 115 units from the marked spot.

| Special | Tier | Energy | Effect |
| --- | --- | ---: | --- |
| The Claw | Common | 35 | Catch after a 0.45-second warning. Carry the runner, then release to throw for 20 damage. The carry and throw last at most 2.6 seconds. |
| Inhale | Rare | 45 | Pull grounded runners into the mouth, then spit them outward over 1.45 seconds. |
| Divine Intervention | Common | 30 | A finger blocks runners and bullets for 5 seconds. |
| Human Cannonball | Rare | 45 | Launch the captured runner toward a teammate. A collision deals 28 to each. A miss deals 12 to the captive. |
| Reverse Gravity | Rare | 45 | Lift grounded runners for 3 seconds. They can jump downward. |
| The Floor Is Teeth | Common | 30 | Teeth sweep from the aimed side over 2 seconds, biting each runner once for 24. |
| Magnifying Glass | Common | 30 | A focused spot burns for 7 damage every 0.4 seconds for 4 seconds. |
| Ball Lightning | Common | 35 | A bouncing orb lasts 5 seconds and deals 14 damage per pass. |
| The Finger of God | Common | 25 | The marked spot takes 36 damage. Run clear. |
| Possession | Legendary | 40 | Steer a caught runner for 2 seconds. They retain jump and fire. |
| Sneeze | Common | 25 | Blow toward the selected side for 1 second. Runners can run against it. |
| Landmines | Common | 30 | Lay three eggs for 7 seconds. Each explodes for 17 damage when approached on foot. |
| Body Double | Rare | 35 | Two decoy eyes heal the Genie by the incoming shot damage for 6 seconds. |
| Photobomb | Common | 25 | Moving or airborne runners take 24 at the flash. |
| Debt Collection | Common | 30 | Each shot fired by the marked runner over 3 seconds adds 2 damage to a nearby explosion, up to 42. |
| Red Light, Green Light | Rare | 35 | For 2 seconds, moving or airborne runners take 10 damage every 0.3 seconds. The Genie closes its eyes and cannot attack. |
| Mutually Assured Destruction | Rare | 0 | Immediately trade 12% of maximum HP for a full energy bar. Requires missing energy and enough HP to survive. |
| Stop Time | Legendary | 45 | Immediately freeze both sides’ bullets, waves and flying goo for 3 seconds. Players can move and shoot. Wait another 3 seconds before freezing again. |
| Mirror World | Rare | 40 | Pair the aimed runner with the farthest other survivor. During the 1.2-second warning, either can jump or move more than 115 units from their mark to cancel both moves. Otherwise they cross over 0.7 seconds. Requires two survivors. |
| Parasite | Common | 30 | Drain 6 HP per second for 6 seconds. Touching a teammate transfers it at most once per second. |
| Hostage Situation | Rare | 40 | For 4 seconds, hits on the linked weak spot hurt the captive by up to 5 per shot. Two jumps break the link. |
| Rewind | Legendary | 45 | Show positions from 3 seconds before casting. After a 1.2-second warning, pull caught runners there over 0.75 seconds and return surviving bullets to their earlier positions. Health, ammo and eliminated players stay unchanged. |

**Resurrection** is a legendary passive wish. One second after defeat, a puppet starts firing a 6-damage shot at a surviving runner every second.

## Basic playtest

Short simulated fights tried each wish separately against three bots. The bots aimed for weak spots and jumped waves. They did not model human reactions to every warning. Clap wiped the group in 4.8 seconds when ignored, so its damage dropped from 40 to 20. A timed jump avoided it entirely. Stop Time could recover its own energy cost during a freeze, so it now requires a thaw interval. The remaining values are starting points for human play.
