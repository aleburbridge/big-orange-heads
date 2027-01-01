# Arcade rules for playtesting

For new games and adaptations, see [Implementing a minigame](../../docs/minigames.md).

Arcade games read the host’s per-game settings from [the options file](../../spec/big-orange-heads-options.json). Games that use strength sample it at the start of the round. Modifiers benefit whoever belongs to the chosen side when play begins. Each game applies IQ only inside its accepted finish callback.

## Async Chess

White starts with a full army. Black has eight shared pawns. The board has the same orientation everywhere, with Black moving down. Select a piece and tap a highlighted destination. The host processes moves in arrival order, checking the current board, the player’s side and the player’s own timer. A rejected move costs no time. A moved Black pawn rests for the same duration as its mover, so ready teammates can keep playing other pawns.

Pieces follow ordinary chess movement, including initial two-square pawn moves and diagonal captures. There is no check, castling or en passant. A White pawn reaching the top becomes a queen. Black wins immediately on reaching the bottom or capturing the White king. White wins on capturing or permanently blocking every pawn, or surviving the clock.

The clock starts at 60 seconds. Each additional human beyond the first takes two seconds off. Each point by which mean human strength exceeds Genie strength adds half a second, or subtracts it when the Genie is stronger. The clock modifier changes the time by a quarter of its base in the winning direction for that side. The combined limit stays between half and twice the base duration. The other modifier shortens the usual three-second wait by 25%. Chess grants one IQ at any round number, subject to the orange-head lock.

## Playing the Ponies

Humans pick #1 Sakura Dash, #3 Symboli Runner or #4 Gold Star. Multiple humans can pick the same horse. Only the Genie can pick #2 Ganondorf’s Horse, the Genie’s only choice. The first legal pick locks. After 30 seconds the host fills empty picks at random from each seat’s options.

All four run automatically for one 320-unit lap. At the default pace, a clean lap without a head start or Gallop takes about 32 seconds. Each of the three regular horses has a 50% chance to jump each of the four hurdles. On a miss, the rail stays up and the horse flashes while it runs at half speed for one second, costing half a second on the clock. Its backers see “Missed hurdle!” on their phones. Ganondorf’s Horse is 50% bigger and smashes through its section of each hurdle. Keep racing past unpicked finishers. The first picked horse across wins for its side. Draw uniformly among picked horses that finish at exactly the same time.

Each horse gets a fresh random pace every eight strides. The Genie gets a 1% head start per human. Strength has no effect. Flying Start adds ⅛ of the track, with the total lead capped at 40% and rounded to whole units. Gallop doubles every sixth step. A side’s perk applies once to each horse that side picked.

## Thing-Thing Arena Classic

Open `/?demo=thing` on the local server. Grant starts as the Genie. Use the left stick to move and jump and the right stick to aim and fire. Find the keycard and reach the fixed exit within 90 seconds. Switch seats at Ready to try a zombie. Check contact damage, individual respawns and returning ahead of the Genie after leaving the screen.

Compare the [rules](../../spec/big-orange-heads-game.md#thing-thing-arena-classic) with the [simulation](thing/match.ts) and [source artwork notes](../../assets/thing/README.md). Check escape, death and timeout separately. The result should stay visible on both screens before the match advances.

## Checking the games

Run `npm test -- src/arcade` from the project root. The tests drive host input, reconnect snapshots, IQ, tuning, scoring, simultaneous play and pause behavior using a manually advanced clock. The phone controllers and artwork still warrant playtesting on physical devices.
