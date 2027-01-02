# Omega Genie runner wish playtest

**Try the runner demo** at `/?demo=omega-runners`. Choose Peaches before pressing Ready. Hold Shoot, jump with 1–9 rounds left, then reverse direction to leave a firing copy. Olive is your reload partner and carries a shorter magazine. Pip has Higher Education, Galaxy Brain and Seismic Activity. The regular game starts with no wishes.

## What I would change next

1. **Watch for deliberate damage farming.** Mutually Assured Destruction with Emergency Reserves dealt 1,610 team damage against 536 without wishes under machine gun pressure. Each hit empties the gun and immediately refills it for the next hit. Brain Damage alone produced 1,216. The targeted runner died in each case. Try limiting the explosion to bullets earned by finishing a timed reload, or give retaliation a short cooldown. Test burns too, since small ticks can trigger a full response.
2. **Check how often standing still wins.** Room Temperature IQ produced 1,772 versus 728 while planted on an eye. It spent 30 IQ. Blood Transfusion doubled damage from 728 to 1,456 just by stacking two full-health runners. Peer Review nearly doubled it to 1,448 by starting on opposite eyes and holding Shoot. Try requiring a transfer before the Blood Transfusion bonus, and reward alternating targets for Peer Review if players never move.
3. **Give players a reason to take the situational cards.** My Nakama moved staggered team damage from 724 to 728. Matched reloads gave no gain. With Sawed Off, linking raised 964 to 1,168. Show the prospective partner’s magazine size or reload progress. Nepotism needs another player to earn IQ. A teammate with Higher Education supplied 45 IQ and two missiles, even when both owned Nepotism. Without an IQ source it did nothing.
4. **Test the high burst combinations against people.** Last Laugh, Sawed Off and One in the Chamber together reached 2,896 versus 732 while jumping. Reverse Engineering with Sawed Off reached 1,604 versus 536 under pressure and left the targeted player at 45 HP instead of dead. Short magazines greatly increase the time spent reflecting fire. Slams and lasers remain counters.

## Which wishes change decisions?

| Situation | Observation |
| --- | --- |
| Deliberately dodge | The same successful escapes produced 707 damage normally, 741 with Bravery and 1,242 with Adrenaline Junkie. Calculated Risk earned 40 IQ. Bravery rewards a late escape, but its payoff is easy to miss compared with copying an attack. |
| Leave the weak spot | Photographic Memory added 27 damage in the roaming routine and zero with perfect aim. Ricochet added 18 while roaming. Its real use is staying on a wall during the heart phase. A player already aiming well can ignore both. |
| Hold the trigger | Belt Fed and Lobotomy raised 728 to 844 and 900 without new inputs. They are mechanically reliable and give little reason to change an existing habit. Reloading Is for Cowards raised 728 to 960 but spent all 100 IQ. |
| Decide when to reload | The timed tap took Muscle Memory from a 724 baseline to 844. Repeatedly buying reloads with Student Loans reached 1,040 and spent all 100 IQ. Zero at the next offer risks a forced head. |
| Trade IQ for power | Higher Education farmed 45 IQ in 18 seconds of accurate shooting, exceeding the 20 IQ opening penalty used in this playtest. With uncapped IQ, monitor long fights and Galaxy Brain. A locked orange head cannot gain or spend IQ, making several cards dead picks. |
| Coordinate under pressure | Cover Me! raised 192 to 760 in the low-health overlap routine, but gave no benefit with identical reloads. Organ Donor had no transferable cards in the single-wish runs. Its value should increase later in a reign. |

Ignorance Is Bliss, Monkey See Monkey Do, Mind Over Matter, Unionize and Personal Space also left the measured totals unchanged in these routines. They need specific movement, IQ, incoming hits or teammate timing. The [individual tests](../src/arcade/heart/wishes.test.ts) exercise their triggers directly. Check whether real players can tell when those conditions are met before cutting the cards.

## Adjustments already made

| Input | Without the wish | Initial team damage | Revised team damage | Change |
| --- | ---: | ---: | ---: | --- |
| Jump every 50 ticks with The Floor Is Lava | 732 | 4,280 | 1,432 | Cap the chain at two extra rounds per shot. |
| Reverse every 10 ticks with Afterimage | 728 | 3,440 | 1,436 | Give reversals and dashes separate two-second cooldowns. |

Other fixes prevent recursive jump refreshes, spending a destroyed Glass Cannon reserve, inheriting an already-owned unique unlock and carrying double damage into IQ-funded shots. Running Start tolerates a short gap between releasing one direction and pressing the other.

## Reproduce

The [trial suite](../src/arcade/heart/trials.test.ts) normally checks each damage wish against a routine that triggers it, alongside IQ and interaction checks. Set `OMEGA_TRIALS=1` to print the full comparison of 50 wishes across ten routines with matching no-wish baselines. The two humans start at 100 IQ. Each run lasts up to 18 seconds at 60 simulation ticks per second. A high-health Genie keeps the eyes open so strong builds do not finish early. The Genie starts with full energy. The rescue routine starts one runner at 22 HP and the other with five bullets. The pressure, rescue and escape routines issue actual boss inputs. Other routines isolate shooting or movement.

These are scripted team damage totals, rounded to the nearest point. They include the second human. The trials do not estimate win rates, test physical phone latency or establish which cards people find fun. A dash in the output means all four recorded values matched the baseline. Each result shows team damage, first runner IQ, first runner HP and second runner HP, in that order.

Run from the game checkout in PowerShell.

```powershell
$env:OMEGA_TRIALS = '1'
node node_modules/vitest/vitest.mjs run --disableConsoleIntercept --silent=false src/arcade/heart/trials.test.ts
Remove-Item Env:OMEGA_TRIALS
```

The [game guide](../spec/big-orange-heads-game.md#omega-genie-wishes) lists each card and its stacking policy.
