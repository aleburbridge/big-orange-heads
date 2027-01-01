# Async Chess playtest

**Keep the new spacing and waits for the next phone session.** At five to eight seats, 75 of 400 Classic rounds previously ended within ten seconds. With four empty ranks, none did. Human wins at three seats climbed from 23 to 49 per 100. The remaining issue is how easily the Genie can respond to coordinated attacks in large rooms, especially in Bullet Time.

## Room size and first moves

The table counts human wins per 100 rounds without wishes. Seats include the Genie. “Before” uses the pawn-only board at `d3a39d1`. The other columns use the committed balance changes through `f239492`. The Genie moves first except in rotated runs, which vary who gets the first move.

| Seats | Before | Classic | Classic rotated | Bullet | Bullet rotated | Chess960 | Shogi |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 23 | 49 | 52 | 50 | 59 | 56 | 50 |
| 4 | 64 | 52 | 54 | 49 | 53 | 42 | 45 |
| 5 | 99 | 55 | 53 | 44 | 49 | 36 | 48 |
| 6 | 100 | 45 | 63 | 40 | 63 | 33 | 42 |
| 7 | 100 | 44 | 68 | 68 | 72 | 56 | 41 |
| 8 | 100 | 49 | 67 | 79 | 84 | 57 | 49 |

- In eight-seat Classic, mean play time rose from 12.25 to 39.57 seconds. The Genie’s starting position in the bot order still matters. Rotate the Genie and record how quickly they spot the first threat in real rooms.
- In eight-seat Bullet Time, 14 of 100 rounds finished in under ten seconds, down from 100. The new round clock is 24 seconds. Try defending on a phone before making further changes. Bot reaction delays stay fixed when chess speeds up.
- Check a few Chess960 layouts with five or six seats. The bots had more trouble reaching the king in those rooms. Shogi was steadier.

## Which wishes change a move?

Each cell shows **rounds with an effect / rounds with a follow-up**, out of 100 Classic rounds. A follow-up means any human subsequently moved the transformed piece, the Mitosis copy or the piece brought forward by Trade Places. For a pair, both counts refer to the swap.

| Wish | 3 seats | 4 seats | 8 seats |
| --- | ---: | ---: | ---: |
| Fortify | 100 / 100 | 100 / 100 | 100 / 92 |
| Crowning Glory | 80 / 59 | 63 / 51 | 27 / 19 |
| Group Project | Ineligible | 75 / 66 | 83 / 76 |
| Identity Theft | 65 / 63 | 46 / 44 | 18 / 16 |
| Mitosis | 81 / 70 | 63 / 47 | 27 / 18 |
| Fortify + Trade Places | 3 / 3 | 5 / 5 | 23 / 22 |
| Crowning Glory + Trade Places | 2 / 2 | 2 / 2 | 2 / 2 |
| Group Project + Trade Places | Ineligible | 2 / 2 | 6 / 5 |
| Identity Theft + Trade Places | 25 / 24 | 16 / 16 | 4 / 3 |

**Trade Places** saw a swap in 90 of 1,100 rounds across all eligible pairs. In 86 of those 90, someone moved the advanced piece again. The pairing worth watching is Crowning Glory. A queen can already move in eight directions, so a swap needs to solve a specific problem like getting past a friendly blocker.

For the remaining unique wishes, the number of rounds with an effect at three, four and eight seats was 67 / 67 / 72 for Flat Earth, 94 / 92 / 87 for the low-IQ straight capture, 67 / 73 / 64 for Alley-Oop and 41 / 44 / 42 for Royal Bodyguard.

### Plays verified against the host

These lines show possible decisions. They assume White makes only the moves listed.

- **Mitosis** can split one threat in two. A pawn captured from e3 to d2. Just 50 ms later another player used the copy on e3 to take f2. White’s queen took d2 and the f2 pawn took the king. Without the wish, the second pawn was missing. Keep this interaction and consider highlighting the fresh copy for teammates.
- **Identity Theft** let a team turn the Genie’s knight against its king. White played g1–f3–g5. The human pawn on h6 took g5, became a knight and jumped back through f3 to e1. A teammate made the first jump.
- **Trade Places** let a Fortify rook on d5 swap diagonally with a teammate’s pawn on e4. The team then took e2 and e1. This attack worked only with the swap. The bot looks for ways to advance a non-pawn and misses sideways escapes. Keep the prerequisite and try showing the new attack squares before confirming a swap.
- **Group Project** turned a pawn into a queen on e3 after three humans moved it from e7 through e5 and e4. The last mover owned the wish. Mark eligible pawns before selection so the holder can spot a handoff.
- **Flat Earth** let an a3 pawn take h2 across the board edge. A teammate without the wish then took g1 and promoted. The wrap mattered even though the second player had ordinary movement.
- **Alley-Oop** can open a second attack. After a teammate used the Fortify rook to take e2, the opener could immediately move another pawn. The rook stayed locked. The regression test checks both moves.

### What to watch next

- **Fortify** still threatens an unanswered king capture in 3 seconds. In an eight-seat replay White stopped it by taking the rook on e2 at 2.2 seconds. The ordinary pawn relay from e7 through e5, e4, e3 and d2 now takes 6 seconds. Check whether players notice the rook quickly enough.
- **Royal Bodyguard** gives the Genie a visible sacrifice. **Too Dumb to Know Better** opens a straight capture route below 40 IQ. Starting at 100 IQ, the base penalty alone takes four losses to cross that threshold in reign 1 and three in reign 6. Both change how players defend, even when their win rates differ.
- **Blitz, March, Take Five and Gambit** are the least distinct choices by design. All shorten the same personal clock. Try asking players which move they made differently because of the wish. If they struggle to name one, revisit Blitz and Gambit first. Opening Book already has a tactical use. In a three-seat replay the opener could start a second file at 1.44 seconds while the rook was still cooling until 1.5.

## Method

The pass covered 4,300 Classic rounds and 3,000 additional rounds across twists and starting orders. Run `node tests/chess-playtest.mjs` from the game checkout for Classic and the wish combinations. It uses the actual round and demo bots with seeds 1–100. The human wish holder rotates. The low-IQ holder starts at 30 IQ. A pawn copying another pawn and ordinary promotions do not count as transformations. A reset counts only when it clears remaining time before the game ends.

Additional runs used the same seeds with the other twists and rotated starting delays by assigning bot index `(seat + seed) % seats`. Scripted inputs checked the specific plays above. The bots favor captures and rarely plan handoffs or defend the king deliberately. These are simulated rounds without menus, network latency or physical phones. The browser controller check covers the tallest board at 320×568 and 568×320.
