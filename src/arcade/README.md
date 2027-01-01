# Arcade games

See the [minigame guide](../../docs/minigames.md), [rules](../../spec/big-orange-heads-game.md) and [catalog](../catalog.ts). Each regular game owns its balance, twists and wish behavior. Game-specific options live under `minigames` in the [options file](../../spec/big-orange-heads-options.json).

## Async Chess

[Chess](chess.ts) gives each player a separate clock. The humans share black pawns. Validate the source and destination against the current board on arrival. Capture the king or promote a pawn for a human win. The Genie wins on timeout or when no pawn can advance. The white rank changes for Chess960 and Shogi. The phone uses the same move rules for highlighting.

## Horse Race

[Horse Race](race.ts) accepts either hoof first, then alternate taps with consecutive sequence numbers. The host awards distance and personal bonuses, then passes the new position to the [broadcast](raceBroadcast.ts). The first finisher wins for their side. A reconnect restores foot, count and position.

## Other games

[Heart Attack](heart/match.ts) resolves shots, boss attacks and jumps. [Penguin’s Arena](penguins/match.ts) resolves throws, pickups and ring-outs. [Temple Run](temple/match.ts) is a succession showdown alongside [Bumper Balls](../showdown/index.ts). Test both roles from the [solo demo](../../README.md#solo-demo).
