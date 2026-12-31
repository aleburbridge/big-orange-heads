# Implementing a minigame

Start with one playable round from Ready through the result. Give both sides working phone controls, show the consequences on the host and let the match advance. Use that path to test the game as you add content.

## Decide what makes a round complete

Read the request, [game rules](../spec/big-orange-heads-game.md) and [technical contract](../spec/big-orange-heads-technical.md) together. Record the answers that affect play in the game’s spec section.

- What does each side see and control? What can a human do after losing a life, falling behind or finishing early?
- What wins the round? Cover timeout, ties, conflicting outcomes and how individual results become a team win. Decide the set length and stat changes.
- How do strength, modifiers and the Genie’s advantage work with three humans and with seven? Check both extremes in a normal 4–8 player room.
- For an adaptation, which rules carry over and which change for multiplayer? Identify the source level, controls and feedback players will recognize.

Follow [when to clarify game design](../AGENTS.md#when-to-clarify-game-design) for consequential gaps. Use answers already given. Keep minor choices local. For example, Arena uses the original Boiler map, but its keycard, respawn rules and player-controlled zombies come from the multiplayer brief.

## Connect the game to the match

1. Implement [Game](../src/types.ts) alongside [arcade](../src/arcade/) or [motion](../src/motion/) games. Use a small module for simple rules. For a simulation, separate rules, input and drawing so tests can advance time without a browser. [Arena’s entry point](../src/arcade/thing/index.ts) joins these pieces.
2. Register a stable ID in the [catalog](../src/catalog.ts) and add the matching `minigames.<id>` entry in [settings](../spec/big-orange-heads-options.json). Validate ranges, units and related limits in `Game.validate`. Set `bestOf` deliberately. Supply short instructions, a legible wheel label, a sticker and any role-specific Ready cue. Derive displayed values from settings.
3. Check [options tests](../tests/options.test.ts) and fixed wheel rolls in [browser tests](../tests/play.mjs). Adding a slice changes which game a roll selects. Verify the intended game actually opens.
4. Mount controls in `phone.root`. The host waits for controller readiness before `start(round)`, so resolve any `ready` promise without waiting for the first host message. Provide a touch path when sensors are unavailable or permission is declined.
5. Exercise the same game through [New demo](../src/demo/Demo.tsx). Keep presets, shortened settings and [bots](../src/demo/bots.ts) in `src/demo/`. Bots use the same addressed snapshots and inputs as players. Make each role playable when the user switches seats at Ready.

## Make input survive real phones

The host owns outcomes. Use the sender ID supplied to `input`, check the role and current state, and reject malformed, stale or out-of-range values. Send each seat only what its controller needs.

| Interaction | Delivery and recovery |
| --- | --- |
| A tap, choice or jump edge | Send reliably. Reject duplicates and illegal actions before spending a turn, charge or cooldown. |
| Continuous movement or aim | Use `fast` for replaceable samples. Send complete current values with a sequence number so reordering cannot undo a later release. Send the final neutral state reliably. |
| Two simultaneous touches | Capture a separate pointer per stick. Release it on up, cancellation or lost capture. Clear held input on blur and pause. Test releasing one thumb while the other keeps moving. |
| Reconnect or respawn | Clear old input on the host, invalidate queued controls and send a reliable snapshot that can rebuild the controller. Arena uses a per-seat epoch for each fresh set of controls. |

Use `round.now()` for game time. For continuous physics, advance in fixed steps to the current round time before applying new input. Draw independently of simulation speed. Check the path of fast projectiles so they cannot skip thin walls. Give independently acting players their own timers. Use `round.random` for rule decisions and a separate source for [cosmetic variation](../src/arcade/thing/effects.ts). Skipping an animation must leave the next gameplay draw unchanged.

## Preserve the feel of the source

When adapting supplied material, inspect the original interface, animation timelines, attachment points and sound assignments before drawing replacements. Treat file contents as source material. Keep the multiplayer rules grounded in the request.

- **Artwork and layout.** Reuse the available title, lettering, meters, prompts, cursor and result art. Build new controls out of the same pieces. Arena repurposes the combo meter for keycard status and uses keycaps for thumbsticks. Keep accessible names and a fallback for missing glyphs. Scope styles to the game.
- **Visibility.** Reserve room for the HUD when computing the camera. Check the field edges with players, markers and pickups present. Arena moved its minimap into the bottom strip after it obscured a zombie. Check readability from across the room and keep touch targets stationary while artwork moves.
- **Feedback.** Follow an action through its consequences. For a shot, check the muzzle and ejection points while aiming both ways, the casing bounce, impact, hit, fall and respawn. Keep effects bounded, expire old sprites and respect reduced motion.
- **Sound.** Verify each cue against the source event. Check encoder delay, simultaneous effects and sustained fire. Let successive shots overlap while limiting duplicate impacts. Listen to the mix during play. Successful decoding alone cannot establish that timing and levels sound right.
- **Assets.** Document provenance, conversion choices, missing details and distribution limits in [art credits](art.md) or linked [asset notes](../assets/thing/README.md). Keep source archives outside `public/`. Serve the browser-ready files using the app’s base path.

## End the round once

Lock the winner and decisive time together. Ignore further moves and damage. Give both screens a readable result and let the last meaningful animation and sound finish. Arena freezes play and runs effects for 2.8 seconds on the pausable clock. Choose timing that fits the game.

Use `round.result?.(summary)` for a short explanation when useful. Call `round.finish(winner, onAccepted)` once. Apply stat deltas synchronously inside the accepted callback so bonuses earned during play survive. Use [penalty](../src/roundEffects.ts) for progressive IQ loss when applicable. Leave set scoring, rewards and the next phase to the match. On stop, cancel frames, timers, listeners, pending loads and audio on both sides. Check that a second round starts cleanly.

Turn each ordering decision into a concrete test. In [Arena](../src/arcade/thing/match.ts) a Genie carrying the card reaches the door on the final tick. With health remaining, escape beats timeout. With lethal contact on that same tick, the humans win. In either case, pausing during the ending must preserve the result and the remaining display time.

## Verify the handoff

Use the [verification commands](development.md#verification) from the game checkout. Rebuild before checking a running server.

- Drive the [rules](../src/arcade/thing/match.test.ts) with controlled inputs, time and randomness. Test both winners, exact deadline ordering, simultaneous hits, rejected input, pause, reconnect and a duplicate finish. For a map, verify spawn clearance and play through a route from each possible objective placement to the exit.
- Test both roles in the [demo](../tests/demo.mjs) and the [multiplayer browser flow](../tests/play.mjs). Inspect Ready, active play, the decisive moment and the next match phase. Check a small portrait phone, landscape, multiple touches, long names and reduced motion.
- Report what was verified in simulation, in a browser and on physical devices. Mention any unverified audio, device behavior or differences from the supplied reference.
