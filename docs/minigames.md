# Implementing a minigame

Use the [game rules](../spec/big-orange-heads-game.md) and [implementation interfaces](../spec/big-orange-heads-technical.md#implementation-interfaces). Keep simulation, role balance, inputs, wishes, twists and teardown with the game. Prefer a little local repetition to a shared rules engine.

## Connect the game to the match

1. Register a regular game in [the catalog](../src/catalog.ts) or a succession game in the [showdown catalog](../src/showdown/catalog.ts). Both feed `minigames`. Keep IDs stable and unique across the two lists. Showdown key order determines the seeded draw. Regular games also need stable IDs for twists and wishes. Validate your tuning from [options](../spec/big-orange-heads-options.json). Start with the smallest controller that communicates each role’s objective.
2. Use the roster snapshot and selected twist at round start. Provide at least five distinct repeatable wishes per role in every twist. Use the optional twist argument to omit wishes that cannot apply, as in [Killer Geen Black](../src/arcade/geen/wishes.ts). Apply each owner’s copy count locally. Count progress in the game instance, call `round.adjustIq(id, delta, reason)` at the qualifying action and leave the deal to the session. The session awards Genieousness and applies the resulting IQ changes at settlement. Give each gain and deduction a short public label. Reuse it for every occurrence so the results screen can total repeated changes.
3. Set the game’s `ready` sticker, role hints, landscape requirement and optional preload cleanup in its definition. Set `introMs` and `countdown` there for games with special timing or placement. At Ready, show the title and twist description on the TV. On phones, center the game’s animated sticker and ready button together. Keep any orientation hint below the button. Keep private state off the TV. Show only the selected Genie mask and use the Steeplechase Face for human portraits. See [art credits](art.md) before using existing material.
4. Add the matching ID to [demo definitions](../src/demo/definitions.ts) with its URL presets, [bot moves](../src/demo/moves.ts) and three seven-second [Ready examples](../src/demo/examples.ts). TypeScript checks the game list and example count. Use ordinary controller packets. Skip host audio when `round.silent` is set. Keep demo state in [src/demo](../src/demo/). See [Ready scenarios](development.md#building-a-ready-scenario).
5. A succession showdown uses the [showdown contract](../src/showdown/types.ts) and returns a human seat ID. The outgoing Genie has no competing seat. Keep its cooldown on the same simulation clock as human play.

Set `music` on the game definition. Use [roundTrack](../src/roundTrack.ts) for files in `assets/audio/music` or supply a URL and phase mixes directly. The [host player](../src/gameMusic.ts) owns one loop per round, including the Ready previews. Put recorded effects in `assets/audio/<game>/<cue>.webm` as Opus audio. Create a [gameAudio](../src/arcade/gameAudio.ts) bank with the folder and cue names, then call `play`, `pause` and `stop` from the game. Keep pitch, gain, offsets and event timing local. Register synthesized voices with `track` so teardown stops them too. The [shared audio module](../src/audio.ts) owns the context and gesture unlock.

## Time the countdown and victory screen

Every round, including rematches and showdowns, ends with a victory screen. Playing the Ponies alone skips the opening countdown (`countdown` set to `skip`) and goes straight from the entrance to untimed horse selection.

- **Countdown** — In all other games, after everyone is ready, show a visible countdown for **at least 5 seconds**. In Bumper Balls, let riders spawn first, then count from five to one on the island clock with the field unobstructed on both screens. For other countdowns, the [Genie’s hand](../src/RoundPanel.tsx) counts down from five fingers to one on the shared screen and phones in both multiplayer and the solo demo. Play the matching foil sound on the host when each new count appears. Start the gameplay clock and accept gameplay input only when the countdown ends.
- **Victory screen** — Once the outcome is final, show the winning side or player for **at least 5 seconds** before advancing. Measure from when the winner is visible, even if an ending animation begins earlier. One second after the winner appears, the TV launches confetti as the invincibility music starts. The success effect plays only on the final Genie win screen. Pause the sequence with the round and stop it when the winner banner gives way to the recap or return flight.

Use the host’s pausable clock to keep the shared screen and phones in sync. Preserve the remaining time across pauses and reconnects.

The shared [session](../src/session.ts) runs both screens for the host and phones. The Cloud Palace flies away before the countdown and returns after the victory screen and [Results](../spec/big-orange-heads-game.md#iq-and-orange-heads). Draw the opening frame at game time zero and keep the final frame available until `stop()`. Use the round clock for simulation and call `finish` once the outcome and ending animation are complete. The session holds the next choice timer until the return flight ends.

## Make input survive real phones

The host owns outcomes. Use the sender ID supplied to `input`, check the role and current state, and reject malformed, stale or out-of-range values. Send each seat only what its controller needs.

Use [phoneControls](../src/phoneControls.ts) for sticks, held buttons and swipes. Bind each hit target once. Keep gesture geometry and packet contents in the controller. On interruption, clear held keys and call `reset()` before sending the neutral state. Reset silently when a new epoch arrives or the game pauses. Call `stop()` on teardown.

For continuous input, call [`freshInput(data, epoch, previous)`](../src/messages.ts) before reading a sample. Validate the action and its fields, including each normalized stick `axis`, before advancing the seat’s sequence number. Keep a separate counter or pickup ID when a reliable action can arrive after newer movement.

| Interaction | Delivery and recovery |
| --- | --- |
| A tap, choice or jump edge | Send reliably. Reject duplicates and illegal actions before spending a turn, charge or cooldown. |
| Continuous movement or aim | Use `fast` for replaceable samples. Send complete current values with a sequence number so reordering cannot undo a later release. Send the final neutral state reliably. |
| Two simultaneous touches | Capture a separate pointer per stick. Release it on up, cancellation or lost capture. Clear held input on blur and pause. Test releasing one thumb while the other keeps moving. |
| Reconnect or respawn | Clear old input on the host, invalidate queued controls and send a reliable snapshot that can rebuild the controller. Penguin’s Arena uses a per-seat epoch for each fresh set of controls. |

Use the [round loop](../src/roundLoop.ts) for continuous fields. Return the winner from `frame` only after the ending animation. The loop schedules frames, guards completion and calls the game’s pause and cleanup handlers. Use `fixedSteps` for tick-based simulation, `periodicDelivery` for regular snapshots and `reconnectSeat` to reset and refresh a single seat. Keep exceptional reliable sends such as impacts and eliminations in the game. The chess deadline and untimed horse selection have their own clocks and scheduling.

Use `round.now()` for game time. For continuous physics, advance in fixed steps to the current round time before applying new input. Draw independently of simulation speed. Check the path of fast projectiles so they cannot skip thin walls. Give independently acting players their own timers. Use `round.random` for rule decisions and a separate source for cosmetic variation. Skipping an animation must leave the next gameplay draw unchanged.

Size canvas buffers to the visible field and device density. [Killer Geen and Omega Genie](../src/arcade/fieldCanvas.ts) keep 16:9 world coordinates at every size. Omega Genie draws its stop-motion puppet on a separate layer so the browser can reuse it while the action continues. A paused field must survive a resize. A phone that finishes interpolating can wait for its next packet, image load or resize.

Use [imageAssets](../src/imageAssets.ts) to start progressive loading with `preloadImage`, wait for pixels with `decodeImage` or group sprites with `spriteBatch`. Clear display-owned batches on stop to detach late callbacks. Keep fallbacks with the renderer.

For a 3D field, [mount WebGL behind the 2D labels](../src/worldRenderer.ts). Create one [worldAssets](../src/worldAssets.ts) instance per display. Load GLBs with `model(url)` and put the rendered objects in its `world`. Abort the display on failure or stop to release decoded resources. A rotating preview can pass its stable root as the second argument to reuse downloaded files across examples. Penguin’s Arena and Bumper Balls require a WebGL 2 context. Keep the input surface stable while loading and show a short message if the browser cannot create the context. Bumper Balls uses the island camera for targeting. Copying an entire WebGL frame into a 2D canvas can block the main thread until rendering finishes.

## End the round once

Finish once after the deciding play and any in-game ending animation. Reject repeated or late input. Cancel animation frames, listeners and timers on stop. Dispose of GPU resources. Continue simulating if optional artwork or 3D rendering fails. Keep reduced motion readable.

## Verify the handoff

- Run `npm run check`. The [browser contract suite](../tests/roundContracts.mjs) plays every registered game with real controllers, rejoins both roles and checks results and cleanup. The [preview tests](../tests/previewExamples.test.ts) and [music checks](../tests/gameSound.mjs) use the same catalog.
- Run the same inputs at different drawing rates. Test ties, a last-moment action, a disconnect with held input, and reconnect while paused.
- Test both roles with three and eight seats. Check the shortest phone in portrait and landscape. Confirm that changing seats or masks leaves other players untouched.
- Test a repeated wish and its interaction with every twist, the forced head, the last heart and the new Genie’s clean start. Follow [verification](development.md#verification).
