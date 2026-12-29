# Arcade rules for playtesting

The three games read the host’s per-game settings from [the options file](../../spec/big-orange-heads-options.json). They sample strength at the start of the round, including active temporary boosts. Modifiers benefit whoever belongs to the chosen side when play begins. Each game applies IQ only inside its accepted finish callback.

## Async Chess

White starts with a full army. Black has eight shared pawns. The board has the same orientation everywhere, with Black moving down. Select a piece and tap a highlighted destination. The host processes moves in arrival order, checking the current board, the player’s side and the player’s own timer. A rejected move costs no time. A moved Black pawn rests for the same duration as its mover, so ready teammates can keep playing other pawns.

Pieces follow ordinary chess movement, including initial two-square pawn moves and diagonal captures. There is no check, castling or en passant. A White pawn reaching the top becomes a queen. Black wins immediately on reaching the bottom or capturing the White king. White wins on capturing or permanently blocking every pawn, or surviving the clock.

The clock starts at 60 seconds. Each additional human beyond the first takes two seconds off. Each point by which mean human strength exceeds Genie strength adds half a second, or subtracts it when the Genie is stronger. The clock modifier changes the time by a quarter of its base in the winning direction for that side. The combined limit stays between half and twice the base duration. The other modifier shortens the usual three-second wait by 25%. Chess grants one IQ at any round number, subject to the orange-head lock.

## Horse Race

Begin with either hoof, then alternate. Each reliable message carries the foot and the next tap number. Repeated feet, gaps and replays have no effect. The first horse to reach 80 units wins for its side. The host resolves simultaneous finishes in arrival order.

The Genie gets 1% of the track per human. Every rider gets 0.5% per strength point above starting strength. Flying Start adds ⅛ of a track. The total lead is capped at 40% then rounded to whole units. Gallop doubles every sixth valid step.

## Pachinko

Slide horizontally and lift to drop. With a keyboard, use the arrow keys to aim and Space to release. The numbered balls match player badges. Aim previews can be dropped. Each release travels reliably with an increasing launch ID. The host tracks each ball separately, steps gravity and peg collisions at 240 Hz and credits the first pocket it reaches. A trapped ball drains into the pocket below it after eight seconds. Balls can overlap and do not knock one another aside. Players can release the next ball while an earlier one falls.

Every player gets five balls. The Genie starts with five points per human. Everyone gets one extra starting point per strength above starting strength. The highest individual score wins for that player’s side, with a fair coin flip if the two sides tie. One modifier doubles the first ball released, even if another lands before it. The other guarantees at least a quarter of the highest pocket value on every ball, rounded to the nearest point.

## Checking the games

Run `npm test -- src/arcade` from the project root. The tests drive host input, reconnect snapshots, IQ, tuning, scoring, simultaneous play and pause behavior using a manually advanced clock. The phone controllers and artwork still warrant playtesting on physical devices.
