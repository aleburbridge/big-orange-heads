# Arcade games

See the [minigame guide](../../docs/minigames.md), [rules](../../spec/big-orange-heads-game.md) and [catalog](../catalog.ts). Each regular game owns its balance, twists and wish behavior. Game-specific options live under `minigames` in the [options file](../../spec/big-orange-heads-options.json).

## Async Chess

[Chess](chess.ts) gives each player a separate clock. Humans share every black piece, including the two starting rooks and [promoted pieces](../../spec/big-orange-heads-game.md#async-chess-promotions). Lowercase pieces belong to Black. On each board update, synchronize the phone timer against the host sample. Hide destination hints until ready, but forward attempted moves for the host to time. Keep the piece selected after an early tap. Validate moves on arrival before using the mover’s wishes. Only capturing the white king wins for humans. The Genie wins on timeout or when Black has no legal move. Chess960 and Shogi change White’s back rank. Phones and demo bots use the same move rules as the host.

## Horse Race

[Horse Race](race.ts) accepts either hoof first, then alternate taps with consecutive sequence numbers. The host awards distance and personal bonuses, then passes the new position to the [broadcast](raceBroadcast.ts). The first finisher wins for their side. A reconnect restores foot, count and position.

## Other games

[Omega Genie](heart/match.ts) resolves shots, boss attacks and jumps. [Penguin’s Arena](penguins/match.ts) resolves throws, pickups and ring-outs. [Temple Run](temple/match.ts) is a succession showdown alongside [Bumper Balls](../showdown/index.ts). Test both roles from the [solo demo](../../README.md#solo-demo).
