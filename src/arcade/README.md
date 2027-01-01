# Arcade games

See the [minigame guide](../../docs/minigames.md), [rules](../../spec/big-orange-heads-game.md) and [catalog](../catalog.ts). Each regular game owns its balance, twists and wish behavior. Game-specific options live under `minigames` in the [options file](../../spec/big-orange-heads-options.json).

## Async Chess

[Chess](chess.ts) gives each player a separate clock. The humans share black pawns. Validate the source and destination against the current board on arrival. Capture the king or promote a pawn for a human win. The Genie wins on timeout or when no pawn can advance. The white rank changes for Chess960 and Shogi. The phone uses the same move rules for highlighting.

## Playing the Ponies

Humans pick #1 Sakura Dash, #3 Symboli Runner or #4 Gold Star. Multiple humans can pick the same horse. The Genie rides #2 Epona and predicts which regular horse will be last. Skip the opening countdown. Lock the first legal pick per player and wait for everyone without a timer. A correct prediction costs each human 5 IQ regardless of who wins. Count ties for last at the winning instant.

All four run automatically for one 640-unit lap. At the default pace, a clean lap in Classic without bonuses takes about 32 seconds. Each of the three regular horses has a 50% chance to jump each hurdle. On a miss, the rail stays up and the horse flashes while it runs at half speed for one second, costing half a second on the clock. Its backers see “Missed hurdle!” on their phones. Epona is 50% bigger and smashes through its section of each hurdle. Keep racing past unpicked finishers. The first backed horse across wins for its side. Draw uniformly among backed horses that finish at exactly the same time.

The course starts with four hurdles. Each copy of More Hurdles gives the Genie an independent 80% chance to add one for all horses. Shockwave slows other horses within 5 m per copy for one second when Epona breaks a hurdle.

Each horse draws a stride time between 40 and 60 ms at the start and every eight strides, before bonuses. The Genie gets a 1% head start per human. Strength has no effect. Sprint doubles the distance covered per stride.

The [field](raceField.ts) handles automatic strides, rail and peel contacts, shockwaves and boost deadlines on a shared race clock. Use the highest copy count per passive [wish](race.ts) on a shared horse. Give each player one private charge per copy of Nitro Boost or Banana Peel. The [broadcast](raceBroadcast.ts) follows the current leader at fixed zoom and shows directions and meter gaps at the top.

## Other games

[Heart Attack](heart/match.ts) resolves shots, boss attacks and jumps. [Penguin’s Arena](penguins/match.ts) resolves throws, pickups and ring-outs. [Temple Run](temple/match.ts) is a succession showdown alongside [Bumper Balls](../showdown/index.ts). Test both roles from the [solo demo](../../README.md#solo-demo).
