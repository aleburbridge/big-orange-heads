# Async Chess playtest

**Try four empty ranks between the armies and a shorter personal wait for humans in small rooms.** Replacing Black’s two starting rooks with pawns cut human wins from 47 to 23 per 100 in three-seat Classic. At five to eight seats the front pawns still start on rank five, close enough to take the king in three moves.

## Classic without wishes

Each win column counts human wins in 100 rounds. Seats include the Genie. The first three columns of results use the same seeds and give the Genie the first move. The last two rotate the bots’ starting delays across seats to test how much that matters.

| Seats | With rooks | Pawn start | Trial | Pawn start, rotated | Trial, rotated |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3 | 47 | 23 | 49 | 25 | 52 |
| 4 | 70 | 64 | 52 | 67 | 54 |
| 5 | 99 | 99 | 55 | 99 | 53 |
| 6 | 100 | 100 | 45 | 100 | 63 |
| 7 | 100 | 100 | 44 | 100 | 68 |
| 8 | 100 | 100 | 49 | 100 | 67 |

The trial used four empty ranks at every size. Human personal waits were 2.4, 2.6 and 2.8 seconds for three, four and five seats, then 3 seconds from six seats up. The Genie kept a 3-second wait. The shared piece wait stayed at 1.5 seconds. Round deadlines stayed the same. These are experimental values only.

- **Start with spacing.** With five to eight seats, 75 of 400 rounds ended in under ten seconds. The trial had zero with the Genie moving first. At eight seats, three empty ranks still gave humans 94 wins in 100. Four raised the mean round from 12.25 to 39.6 seconds. Check tall boards for comfortable tapping on small phones.
- **Keep the small-room adjustment.** With four empty ranks and unchanged waits, humans won just 23, 30 and 37 times at three, four and five seats.
- **Check response time with people.** At six to eight seats, rotating starting delays raised trial human wins by 18–24 percentage points. Give both sides a chance to plan during the countdown and measure the first reply before tuning further.

## Other twists

**Halve the Bullet Time deadline in the next test.** On the current eight-seat board all 100 Bullet rounds ended within ten seconds. The spacing and wait trial slowed the rush, but humans still won all 100. Halving the deadline as well brought human wins down to 79. At three through six seats, that combination gave humans 40–50 wins. The bots retain their usual thinking time even in Bullet, so try these timings on phones.

With the same spacing and waits, Shogi gave humans 41–50 wins at all sizes. Chess960 varied more, from 33 wins at six seats to 57 at eight. Check several White back ranks before tuning Chess960 separately.

## Scripted openings

Times are relative to the first human move. These host replays show possible attacks. White can defend.

- **Five to eight seats, no wishes.** Play e5–e3 immediately, e3×d2 at 1.5 seconds, then d2×e1 at 3 seconds. The host rejected handoffs even 1 ms early. White can take the pawn with the king on d2 at 2 seconds. In Bullet Time the unanswered line takes 1.5 seconds.
- **Five seats, two threats.** After e5–e3 and g5–g3, a quick d2×e3 reply still allows g3×f2 and f2×e1 at 3.1 seconds. Waiting until both pawns reach d2 and f2, then taking d2 with the king, escaped that attack.
- **Three seats, Fortify.** The first human plays e7–e5, a teammate takes e2 with the new rook at 1.5 seconds and the opener takes e1 at 3 seconds. Alley-Oop made no difference to that timing. With Royal Bodyguard and two Alley-Oop holders the old five-move line took 6 seconds. Keep the shared wait and watch for Fortify rushes before changing Alley-Oop.

## Wishes on the pawn-only board

Each cell gives rounds with an observable effect / human wins per 100. These runs used the current timings and spacing, with the Genie moving first.

| Wish | 3 seats | 4 seats | 8 seats |
| --- | ---: | ---: | ---: |
| No wishes | — / 23 | — / 64 | — / 100 |
| Trade Places | 0 / 23 | 0 / 64 | 0 / 100 |
| Flat Earth | 59 / 25 | 72 / 70 | 23 / 100 |
| Too Dumb to Know Better | 97 / 33 | 93 / 82 | 58 / 100 |
| Alley-Oop | 59 / 26 | 70 / 63 | 60 / 100 |
| Group Project | Ineligible | 51 / 74 | 15 / 100 |
| Identity Theft | 53 / 28 | 46 / 70 | 13 / 100 |
| Mitosis | 67 / 25 | 64 / 71 | 53 / 100 |
| Fortify | 100 / 21 | 100 / 68 | 100 / 100 |
| Crowning Glory | 65 / 31 | 64 / 68 | 53 / 100 |
| Royal Bodyguard | 18 / 11 | 47 / 47 | 91 / 100 |

**Revisit Trade Places first.** The bot only swaps to bring a non-pawn forward. With the starting rooks gone it never used Trade Places alone. People can still swap pawn histories. Try offering it alongside a teammate’s transformation wish or after the holder picks Fortify or Crowning Glory. Test those combinations before removing the wish.

**Retest other wishes after spacing changes.** Bodyguard reduced human wins at three and four seats, yet failed to save a single eight-seat game. Group Project and Identity Theft had little time to develop in full rooms. The low-IQ straight capture was especially strong at four seats, but the test deliberately kept its holder below the threshold at the start.

## Reproduction

Run `node tests/chess-playtest.mjs` from the game checkout for the current Classic baseline and wishes. The script uses the real host rules, demo bots and seeds 1–100. It rotates the human wish holder, gives the low-IQ holder 30 starting IQ and skips menus, network delays and rendering. Time excludes the countdown. A pawn copying a pawn or promoting normally does not count as a transformation.

Each twist trial used 100 seeds per size with the Genie moving first and no wishes. The comparison with rooks used commit `ac50c5a`. The trial varied the empty ranks in `setup` and multiplied only human personal waits by the trial wait divided by 3. Rotated runs assigned bot index `(seat + seed) % seats`. Bots favor captures and rarely plan defenses or team handoffs. Treat these results as playtest priorities. Small differences in win counts are weak evidence.
