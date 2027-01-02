# Arcade games

See the [minigame guide](../../docs/minigames.md), [rules](../../spec/big-orange-heads-game.md) and [catalog](../catalog.ts). Each regular game owns its balance, twists and wish behavior. Game-specific options live under `minigames` in the [options file](../../spec/big-orange-heads-options.json).

## Async Chess

[Chess](chess.ts) gives each player a separate clock. Humans share every black piece, including [promoted pieces](../../spec/big-orange-heads-game.md#async-chess-promotions). Lowercase pieces belong to Black. On each board update, synchronize the phone timer against the host sample. Hide destination hints until ready, but forward attempted moves for the host to time. Keep the piece selected after an early tap. Validate moves on arrival before using the mover’s wishes. Only capturing the white king wins for humans. The Genie wins on timeout or when Black has no legal move. Chess960 and Shogi change White’s back rank. Phones and demo bots use the same move rules as the host.

The TV shows Black at the bottom and logs each accepted move in order. A White move and the next Black move share a row. Consecutive moves by the same side start new rows. Timing bars show seconds since that side's previous move or the start of play. Each phone puts its own side at the bottom. Both team clocks count down the same round deadline. The phone shows the player’s remaining wait in tenths of a second below a shrinking bar, including wish adjustments. The result marks the teams and surviving pieces with a crown and flag. See the [asset credits](../../docs/art.md#async-chess).

Identity Theft marks the copied piece with `stolen` so it uses the rotating black model on every board, including after a trade, handoff or reconnect.

The [chess sounds](chessAudio.ts) play once on the host. The round clock stays at zero during the countdown. The first live frame cues the start. A new attack on the king sounds a warning even while a piece cools, using the humans’ current wish rules. Play continues through check. The king capture plays the checkmate cue. The result banner pauses play while its sound finishes.

Black pieces carry a shared `readyAt` time. The TV and phones draw a ring from the remaining time divided by half the adjusted human base wait before wishes. Check both pieces for trades. A promotion keeps the wait, a new Mitosis copy starts ready and White can capture a cooling piece. Ignore temporary waits when checking for a blocked board.

## Playing the Ponies

Humans pick #1 Sakura Dash, #3 Symboli Runner or #4 Gold Star. Multiple humans can pick the same horse. The Genie rides #2 Epona and predicts which regular horse will be last. Skip the opening countdown. Lock the first legal pick per player and wait for everyone without a timer. A correct prediction costs each human 5 IQ regardless of who wins. Count ties for last at the winning instant.

All four run automatically for one 640-unit lap. At the default pace, a clean lap in Classic without bonuses takes about 32 seconds. Each of the three regular horses starts with a 50% chance to jump each hurdle. Clear the Rail adds 25 percentage points per copy up to 100%. Active Nitro breaks the rail on contact without a slowdown or IQ penalty. On a miss, the rail stays up and the horse flashes while it runs at half speed for one second, costing half a second on the clock. Its backers see “Missed hurdle!” on their phones. Epona is 50% bigger and smashes through its section of each hurdle. Keep racing past unpicked finishers. The first backed horse across wins for its side. Draw uniformly among backed horses that finish at exactly the same time.

The course starts with four hurdles. Each copy of More Hurdles gives the Genie an independent 80% chance to add one for all horses. Shockwave slows other horses within 5 m per copy for one second when Epona breaks a hurdle.

Each horse draws a stride time between 40 and 60 ms at the start and every eight strides, before bonuses. The Genie gets a 1% head start per human. Strength has no effect. Sprint doubles the distance covered per stride.

The [field](raceField.ts) handles automatic strides, rail and peel contacts, shockwaves and boost deadlines on a shared race clock. Use the highest copy count per passive [wish](race.ts) on a shared horse. Give each player one private charge per copy of Nitro Boost or Banana Peel. The [broadcast](raceBroadcast.ts) follows the current leader at fixed zoom and shows directions, meter gaps, each horse’s backers and the Genie’s last-place prediction at the top once all picks lock.

## Killer Geen Black

[The simulation](geen/simulation.ts) runs the Queen and Workers at 60 Hz. Each [map](geen/maps.ts) depends on total seats. [Movement](geen/motion.ts) and [berry physics](geen/berries.ts) share [terrain contacts](geen/physics.ts). [Personal builds and twists](geen/wishes.ts) affect the round locally. See [movement measurements](../../docs/geen-physics.md), [balance tests](../../docs/geen-balance.md) and [source assets](../../docs/art.md#killer-geen-black).

## Other games

[Omega Genie](heart/match.ts) resolves shots, boss attacks and jumps. [Penguin’s Arena](penguins/match.ts), [Temple Run](temple/match.ts) and [Bumper Balls](../showdown/index.ts) are Genie showdowns. In Penguin’s Arena the outgoing Genie spectates while the humans compete individually. Test both roles from the [solo demo](../../README.md#solo-demo).
