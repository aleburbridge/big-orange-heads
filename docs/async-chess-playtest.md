# Async Chess playtest

**Start with the opening position.** In Classic with five to eight seats, three humans can capture the king with one pawn before anyone needs a second move. This worked without wishes. Short rounds in larger rooms make several wishes hard to evaluate.

## Openings to try

These sequences ran against the host with scripted input and no reply from White. The timestamps show which moves the host accepts. They do not estimate how fast people tap or establish a forced win against a defending Genie.

- **Five to eight seats, no wishes.** Three different humans play e5–e3, e3×d2 and d2×e1. The pawn captures the king on the third move. The front rank starts at rank five in all four room sizes.
- **Three seats, Fortify and Alley-Oop.** The holder opens e7–e5 to make a rook. A teammate plays e5×e2 at 160 ms, which clears the first player's wait. The opener captures the king at 330 ms. Without Alley-Oop, the host rejected that last tap.
- **Three seats, Royal Bodyguard against two Alley-Oop holders.** Repeat the rook attack. The king survives and the rook lands on d2. That capture resets the teammate, who takes the queen on d1. The opener can now capture the king from d1. All five moves were accepted within 640 ms.

First try increasing the empty space in front of the pawn ranks. Then try limiting consecutive Alley-Oop resets on the same piece. Keeping the first handoff preserves the teamwork. Neither change is in the game.

## Which wishes mattered?

Run `node tests/chess-playtest.mjs` from the game checkout. The script runs the real Classic round with the demo bots, setting one wish on one seat at a time. It repeats seeds 1 through 100 for each configuration and rotates the human holder. The low-IQ holder starts at 30 IQ to test the active effect. The Genie moves first. The script skips menus, network latency and rendering.

Each cell shows **rounds with an observable effect / human wins** out of 100. A copied pawn that stays a pawn and a queen that would have promoted anyway do not count as transformations. A cooldown reset counts only when time remained and play continued.

| Wish | 3 seats | 4 seats | 8 seats |
| --- | ---: | ---: | ---: |
| No wishes | — / 73 | — / 99 | — / 100 |
| Trade Places | 100 / 73 | 99 / 97 | 30 / 100 |
| Flat Earth | 48 / 70 | 54 / 97 | 8 / 100 |
| Too Dumb to Know Better | 65 / 80 | 67 / 99 | 12 / 100 |
| Alley-Oop | 88 / 79 | 82 / 99 | 44 / 100 |
| Group Project | Ineligible | 32 / 99 | 6 / 100 |
| Identity Theft | 50 / 79 | 35 / 99 | 0 / 100 |
| Mitosis | 83 / 75 | 91 / 94 | 33 / 100 |
| Fortify | 100 / 84 | 100 / 100 | 51 / 100 |
| Crowning Glory | 83 / 89 | 86 / 98 | 23 / 100 |
| Royal Bodyguard | 61 / 49 | 78 / 97 | 100 / 100 |

The bots prioritize captures and cannot plan a coordinated handoff. Human play could differ substantially. Small win-count differences are weak evidence. Mean times exclude the countdown.

- **Identity Theft** had no effect in 100 eight-seat rounds. The first targets are typically pawns. Compare it with Crowning Glory after slowing the opening.
- **Group Project** needs deliberate coordination. The third move can already be the winning move. Show contributors on the pawn so teammates can plan a handoff.
- **Mitosis** is the most passive reward. It fired in 91 four-seat games, yet the extra pawn often starts behind the attack. Track how often people use that pawn before increasing its power.
- **Too Dumb to Know Better** opens a new capture route. With the 30 IQ base penalty alone, the third loss drops a human below 40 IQ. Consider offering it nearer that threshold.
- **Trade Places** gets the starting rooks into play. Four-seat rounds averaged 18.83 seconds with it and 24.56 without. **Flat Earth** added moves in 54 of those 100 rounds. Both offer positioning choices worth keeping.
- **Royal Bodyguard** made the biggest difference in the smaller room. With eight seats it triggered every time but only extended the mean round from 2.56 to 3.55 seconds. Test the opening fix before adding more guards.
