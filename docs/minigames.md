# Implementing a minigame

Start with one playable round from Ready through the result. Give both sides working phone controls, show the consequences on the host and let the match advance. Use that path to test the game as you add content.

The two worked examples separate simulation, controls and drawing. [Thing-Thing Arena Classic](../src/arcade/thing/index.ts) (Arena) is a wheel game that awards a win to one side. [Bumper Balls 64](../src/showdown/index.ts) is a showdown that determines who becomes the next Genie.

## Decide what makes a round complete

Read the request, [game rules](../spec/big-orange-heads-game.md) and [technical contract](../spec/big-orange-heads-technical.md) together. Record the answers that affect play in the game’s spec section.

- What does each side see and control? What can a human do after losing a life, falling behind or finishing early?
- What wins the round? Cover timeout, ties, conflicting outcomes and how individual results become a team win. Decide the set length and stat changes.
- How do strength, modifiers and the Genie’s advantage work with two humans and with seven? Check both extremes in a normal 3–8 player room.
- For an adaptation, which rules carry over and which change for multiplayer? Identify the source level, controls and feedback players will recognize.

Follow [when to clarify game design](../AGENTS.md#when-to-clarify-game-design) for consequential gaps. Use answers already given. Keep minor choices local.

| Game | What players recognize | What the multiplayer brief adds |
| --- | --- | --- |
| Arena | The Boiler map, weapons and hit effects | The Genie must find a keycard and escape while human players control respawning zombies. |
| Bumper Balls 64 | Riders balancing on patterned balls and knocking each other into the sea | Two to seven humans compete on a shrinking island. The outgoing Genie earns tokens on a private Pachinko board and spends them to throw metal balls. |

## Time the countdown and victory screen

Every minigame round, including rematches and showdowns, must start with a countdown and end with a victory screen.

- **Countdown** — After everyone is ready, show a visible countdown for **at least 5 seconds**. The [Genie’s hand](../src/RoundPanel.tsx) counts down from five fingers to one on the shared screen and phones. Start the gameplay clock and accept gameplay input only when the countdown ends.
- **Victory screen** — Once the outcome is final, show the winning side or player for **at least 5 seconds** before advancing. Measure from when the winner is visible, even if an ending animation begins earlier.

Use the host’s pausable clock to keep the shared screen and phones in sync. Preserve the remaining time across pauses and reconnects.

The shared [session](../src/session.ts) runs both screens for the host and phones. The Cloud Palace flies away before the countdown and returns after the victory screen. Draw the opening frame at game time zero and keep the final frame available until `stop()`. Use the round clock for simulation and call `finish` once the outcome and ending animation are complete. The session holds the next choice timer until the return flight ends.

## Connect the game to the match

Follow these steps for a regular wheel game.

1. Implement [Game](../src/types.ts) alongside [arcade](../src/arcade/) or [motion](../src/motion/) games. Use a small module for simple rules. For a simulation, separate rules, input and drawing so tests can advance time without a browser. [Arena’s entry point](../src/arcade/thing/index.ts) joins these pieces.
2. Register a stable ID in the [catalog](../src/catalog.ts) and add the matching `minigames.<id>` entry in [settings](../spec/big-orange-heads-options.json). Validate ranges, units and related limits in `Game.validate`. Set `bestOf` deliberately. Supply a sticker and short `instructions` for both displays. Use `phoneReady` for role-specific text or a landscape hint, `readyCue(options)` for a TV hint and `wheelLabel` to shorten a long title. See [Heart Attack](../src/arcade/heart/index.ts) for an example.
3. Check [options tests](../tests/options.test.ts) and fixed wheel rolls in [browser tests](../tests/play.mjs). Adding a slice changes which game a roll selects. Verify the intended game actually opens.
4. Mount controls in `phone.root`. The host waits for controller readiness before `start(round)`, so resolve any `ready` promise without waiting for the first host message. Provide a touch path when sensors are unavailable or permission is declined.
5. Exercise the same game through [New demo](../src/demo/Demo.tsx). Keep presets, shortened settings and [bots](../src/demo/bots.ts) in `src/demo/`. Bots use the same addressed snapshots and inputs as players. Make each role playable when the user switches seats at Ready.

For a showdown, use the [showdown contract](../src/showdown/types.ts). Bumper Balls 64 starts from `showdownReady` and returns one human winner and ordered stat prizes. Keep it out of wheel selection and set scoring.

## Match character art to the active role

Use `player.id === round.genieId` for the Genie’s character and the phone’s existing `.phone[data-genie]` selector for its controls. A saved mask is a preference for a future Genie turn. Only the active Genie wears one. Keep human art as the default and use the [Genie renders](art.md#small-portraits-and-minigames) for that role, including score icons.

In Punching, verify one masked boxer on the shared board and the same boxer on the Genie’s phone. Every human gets the Steeplechase Face boxer, including anyone who was Genie earlier. Test a handoff and reconnect with different saved masks. Check that each phone matches its lane.

## Make input survive real phones

The host owns outcomes. Use the sender ID supplied to `input`, check the role and current state, and reject malformed, stale or out-of-range values. Send each seat only what its controller needs.

| Interaction | Delivery and recovery |
| --- | --- |
| A tap, choice or jump edge | Send reliably. Reject duplicates and illegal actions before spending a turn, charge or cooldown. |
| Continuous movement or aim | Use `fast` for replaceable samples. Send complete current values with a sequence number so reordering cannot undo a later release. Send the final neutral state reliably. |
| Two simultaneous touches | Capture a separate pointer per stick. Release it on up, cancellation or lost capture. Clear held input on blur and pause. Test releasing one thumb while the other keeps moving. |
| Reconnect or respawn | Clear old input on the host, invalidate queued controls and send a reliable snapshot that can rebuild the controller. Arena uses a per-seat epoch for each fresh set of controls. |

In [Bumper Balls 64](../src/showdown/phone.ts), drag to steer and lift to coast. As the Genie, switch from Pachinko to the island and tap near the edge. Verify that the simulation keeps running across the switch, an off-island tap costs no token and only the Genie receives the private board.

Use `round.now()` for game time. For continuous physics, advance in fixed steps to the current round time before applying new input. Draw independently of simulation speed. Check the path of fast projectiles so they cannot skip thin walls. Give independently acting players their own timers. Use `round.random` for rule decisions and a separate source for [cosmetic variation](../src/arcade/thing/effects.ts). Skipping an animation must leave the next gameplay draw unchanged.

## Preserve the feel of the source

When adapting supplied material, compare how the game looks, moves and responds to input. Inspect the original interface, animation timelines, attachment points and sound assignments. Treat file contents as source material. Keep the multiplayer rules grounded in the request.

### Choose assets in order

For each model, texture, animation, effect, typeface or interface element, try these sources in order.

1. Use the original asset from the requested minigame or level.
2. Look for a compatible asset elsewhere in the supplied game.
3. Adapt an existing asset to the new role.
4. Create a replacement that matches the source’s proportions, palette and detail.

Arena reuses the Boiler tiles and adapts the combo meter for keycard status. Bumper Balls 64 uses the original island and six riders. For a seventh human it borrows Toad from elsewhere in the cartridge, uses his step cycle for walking and running, and adapts his idle pose for floating.

Document provenance, conversion choices, missing details and distribution limits as in the [Arena asset notes](../assets/thing/README.md) and [Bumper Balls 64 art credits](art.md#bumper-balls-64). Keep source archives outside `public/`. Serve browser-ready files using the app’s base path.

### Match the original in motion

List the poses a player passes through, what triggers each change and how long the transition takes. Check speed thresholds, turns, frame holds and attachment points. Follow one action through its consequences, including what happens after a player loses control.

- **Arena.** Aim both ways and fire. Check the muzzle flash and ejection point against the weapon, then follow the [casing bounce and impact](../src/arcade/thing/effects.ts), hit, fall and respawn.
- **Bumper Balls 64.** Accelerate, turn and stop. Watch the [rider](../src/showdown/rider.ts) blend between idle, walk and run as ball speed changes. Knock a rider over the edge while others keep playing. Check that momentum carries the rider off the lip, the splash meets the wave, and the rider floats with the surface until Blooper picks them up.

For a 3D scene, compare camera angle, perspective, field of view, geometry, texture filtering, lighting, shadows and color against the reference. Preserve the original hardware’s visual character where practical. Check how the scenery moves and how characters interact with it. In Bumper Balls 64 the [water](../src/showdown/water.ts) uses the original wave spacing, amplitude and diagonal texture scroll. Sampling the same triangles that draw the sea keeps floating riders on the visible surface.

Keep effects bounded, expire old sprites and respect reduced motion. Verify each sound cue against its source event. Check encoder delay, simultaneous effects and sustained fire. Let successive shots overlap while limiting duplicate impacts. Listen to timing and levels during play.

### Keep the field readable

Reuse the available title, lettering, meters, prompts, cursor and result art. Build controls from the same pieces, as Arena does with keycaps for thumbsticks. Keep accessible names and a fallback for missing glyphs. Scope styles to the game. Check readability from across the room and keep touch targets stationary while artwork moves.

Reserve room for the HUD when computing the camera. Check field edges with players, markers and pickups present. Arena moved its minimap into the bottom strip after it obscured a zombie.

Show introductory labels long enough for players to find themselves. Use the shared game clock to clear them. In Bumper Balls 64, the host and phone hide rider names, including the phone’s **YOU** label, after ten seconds of play. Keep the countdown and incoming metal ball warnings visible when needed.

## Keep play independent of rendering

Run the same inputs and random draws at different rendering rates. Check that collisions, rewards and the winner agree. Use the host’s elapsed time for shared animations and overlays. Pausing should freeze them. On reconnect, draw the current state without replaying introductions.

If a renderer needs WebGL or large assets, keep a playable fallback while loading and after failure. Switch drawing and input coordinates together. In Bumper Balls 64, a Genie tap goes through the [displayed camera](../src/showdown/island.ts) to the ground plane. When the [overhead view](../src/showdown/view.ts) takes over, the same tap uses the overhead map’s scale and center. Test a tap near the rim in each view.

## End the round once

Lock the winner and decisive time together. Ignore further moves and damage. Let the last meaningful animation and sound finish. In Arena, the victory screen can stay visible after the final effects end to meet the [minimum display time](#time-the-countdown-and-victory-screen).

For a regular game, use `round.result?.(summary)` for a short explanation when useful. Call `round.finish(winner, onAccepted)` once. Apply stat deltas synchronously inside the accepted callback so bonuses earned during play survive. Use [penalty](../src/roundEffects.ts) for progressive IQ loss when applicable. Leave set scoring, rewards and the next phase to the match.

Turn each ordering decision into a concrete test. In [Arena](../src/arcade/thing/match.ts) a Genie carrying the card reaches the door on the final tick. With health remaining, escape beats timeout. With lethal contact on that same tick, the humans win. In either case, pausing during the ending must preserve the result and the remaining display time.

In [Bumper Balls 64](../src/showdown/index.ts), leave a Pachinko ball in flight when the last two riders collide and one falls. Lock the winner, close the board to new drops and let launched balls settle. Verify that each [late stat prize](../tests/showdown.test.ts) is awarded once and a late token cannot trigger another attack. The rescue animation can end at handoff.

On stop, cancel frames, timers, listeners, pending loads and audio on both sides. Check that a second round starts cleanly.

## Verify the handoff

Use the [verification commands](development.md#verification) from the game checkout. Rebuild before checking a running server.

- Drive the [rules](../src/arcade/thing/match.test.ts) with controlled inputs, time and randomness. Test both winners, exact deadline ordering, simultaneous hits, rejected input, pause, reconnect and a duplicate finish. For a map, verify spawn clearance and play through a route from each possible objective placement to the exit.
- Measure the countdown and victory screen separately. Verify that each lasts at least 5 seconds of unpaused time, that early input has no effect and that the next phase waits for the victory screen to finish.
- Test both roles in the [demo](../tests/demo.mjs) and the [multiplayer browser flow](../tests/play.mjs). Inspect Ready, active play, the decisive moment and the next match phase. Check a small portrait phone, landscape, multiple touches, long names and reduced motion.
- For visually complex games, record a short gameplay clip. Compare it with the supplied reference at normal speed for pacing and framing, then step through the collision or state change frame by frame. Capture a shot through respawn in Arena or a knockback through pickup in Bumper Balls 64.
- Turn visible mistakes into repeatable checks. Bumper Balls 64 [tests the shipped motion clips and wave height](../tests/showdownWater.test.ts) and [checks labels and renderer failure](../tests/showdownFallback.test.ts). Try pausing just before the labels expire and reconnecting after the cutoff.
- Report what was verified in simulation, in a browser and on physical devices. Mention any unverified audio, device behavior or differences from the supplied reference.
