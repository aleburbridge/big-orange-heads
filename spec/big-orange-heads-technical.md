# Big Orange Heads technical specification

[Game rules](big-orange-heads-game.md) · [Playtest settings](big-orange-heads-options.json) · [Development guide](../docs/development.md) · [Minigame guide](../docs/minigames.md)

## Technology stack

The host browser runs a single in-memory match. The TV and phone apps use TypeScript, React and Vite. Games mount their own DOM, canvas or Three.js views. Rust serves the local build and brokers connections. [Network setup](../docs/network.md) covers LAN pairing and recovery. The Pages build supports online rooms and a standalone demo.

## Fullscreen

On touch-first devices, request fullscreen once when the player joins or rejoins. Use the Join gesture when available. A restored seat, the host and the solo demo can launch without a tap. If the browser requires another gesture, offer **Go fullscreen** and **Not now**. Respect dismissal and manual exits for the rest of the page visit. Keep play available when fullscreen is unsupported or denied.

Provide a fullscreen toggle in the host lobby, match toolbar, solo demo and phone lobby. The demo controls the entire page, including its embedded phone. On desktop, enter fullscreen only on request. During live play, move the pointer to the top edge to reveal the host toolbar.

## Implementation interfaces

Use the definitions in [types.ts](../src/types.ts) and [showdown/types.ts](../src/showdown/types.ts) as the source of truth. The [catalog](../src/catalog.ts) exposes four regular games and three [showdowns](../src/showdown/catalog.ts) through `minigames`. Each definition provides its title, Ready presentation, soundtrack, host and controller. Only regular games enter the Genie’s choice list. Showdowns retain their individual human winner contract and seeded draw order. [Demo definitions](../src/demo/definitions.ts) cover the same IDs in a separate module.

| Owner | Contract |
| --- | --- |
| Shared round | The [round loop](../src/roundLoop.ts) owns frame scheduling and guards pause, resume, completion and disposal for continuous fields. The game owns simulation frequency, private frames, event delivery, outcomes and resource cleanup. |
| Regular game | Provide a title, instructions, nonempty `twists`, `wishes(side, twist?, context?)`, `validate(options)`, `start(round)` and `controller(phone)`. Optional Ready copy and orientation hints stay with the game. The host passes settings and total seats to `readyCue`. |
| Twist | Provide a stable ID, name and description. Read `round.twist` when building each round. The game interprets the ID and balances the sides. |
| Personal wish | Provide an ID, name and text. The optional context supplies the player’s owned wish IDs and whether the catalog is for an offer. Use it to show the next jump chance on Clear the Rail and the total in the Wish Book. Use `unique` to exclude a previously owned nonstackable wish. Reserve `head` for the forced offer. Supply at least five unconditional repeatable choices per side across all tiers. Set `requires.minHumans` to count players excluding the Genie. List prerequisite IDs in `requires.wishes` when the player must already own all of them. Use `requires.anyWish` for a nonempty list of alternatives where owning one is enough. Check all conditions when dealing and when restoring offers and owned wishes. Set `rarity` to `common`, `rare` or `legendary`. For each ordinary slot, weight nonempty eligible tiers 4, 2 and 1 respectively, then apply tag influence within the selected tier and draw without replacement. Restore the original IDs, tiers and scrambled text without new draws. A penalty wish declares `extraIqLoss` of 5 alongside a smaller gameplay effect. |
| Round | Read the roster snapshot and count IDs in each player’s `wishIds`. Apply effects directly at the action, hit, pickup or other relevant point. Call `round.adjustIq(id, delta, reason?)` with an integer for the affected seat. Supply a short, consistent cause for each gain or deduction. Report a summary with `round.result?.(text)` and finish once with `round.finish('genie')` or `round.finish('humans')`. |
| Phone | Use the supplied root and local clock. Send game-specific payloads through `phone.send`. Render local feedback immediately where useful. The host routes `round.send` to one seat. The controller can handle receive, pause, teardown and asynchronous readiness. |
| Showdown | Register a validator when there are tunable settings. Route the phone with `controller(phone, genie)`. Compete for an individual human ID. Call `finish({winner})` exactly once. Exclude the outgoing Genie from competition. Give that seat only the spectator view or interference allowed by the game. |

**Hidden wish tags.** Define a nonempty list of distinct tags on every wish in each role and twist. Use lowercase words separated by hyphens. Tag IQ gains and high IQ benefits with `high-iq`, IQ losses and low IQ benefits with `low-iq`, and spending with both. Keep tags out of prompts, phone snapshots and saved offers.

[Wish selection](../src/wishes/index.ts) uses each player’s owned IDs in the current catalog before applying eligibility filters. Count each copy once, including unique wishes, and split its vote equally across its tags. The guided fraction at 0, 1, 3, 5 and 8 copies is 0, 1/45, 2/15, 5/18 and 2/5 respectively. Interpolate linearly and cap at 2/5. Later copies still count toward the vote distribution.

Use the existing second roll per slot. Allocate a fraction to each tag equal to its vote share times the guided fraction. Split that fraction equally among matching cards remaining in the chosen tier. A card may match multiple tags. Distribute unused fractions and the ordinary portion uniformly across all remaining cards in the tier. Recompute after each removal. Forced heads consume no rolls.

No shared combat, stat-effect or event system is needed. The host handles totals, offer sizes, timeouts, readiness and transitions. For example, [Omega Genie](../src/arcade/heart/match.ts) keeps the existing `heartAttack` ID and owns its combat rules. The [runner setup](../src/arcade/heart/runners.ts) copies the roster’s wish IDs for the round. Inheritance never edits the roster. Apply IQ changes to the live runner and report them through `round.adjustIq`. The [wish catalog](../src/arcade/heart/wishes.ts) identifies unique abilities. Bonus shots have an owner for damage credit, but only primary hits run the wish triggers.

My Nakama needs a second private selection. Preserve the locked wish slots in `Offer.wishSlots` and replace the prompt with a new partner prompt ID while keeping its deadline. Persist the chosen seat in `PlayerState.nakama` until showdown. Validate both drafts and the eligible teammate list on restore. The combat simulation finishes linked reloads only after clearing the current reload timer.

## Audio playback

Use Opus in WebM for recorded audio. Each page shares [one Web Audio context](../src/audio.ts) across music, buttons, and [game effects](../src/arcade/gameAudio.ts). A gesture on the host or its embedded demo phone can unlock playback. A separate phone unlocks its own audio. Pausing or stopping one round must silence its effects without suspending the shared context. Cache successful cues and allow a failed cue to retry independently. Keep only the latest decoded round soundtrack.

### Button audio

Play [button sounds](../docs/art.md#button-sounds) on the device that received the input, including the embedded demo controller. Each screen cycles through `tarot-1`, `tarot-2` and `tarot-3` on enabled buttons without a dedicated sound, including teammate selection. Hovering is silent. Dedicated sounds leave the cycle in place. On activation, a mask plays its assigned recording and Ready plays one of five random pitches. Selecting or deselecting a wish plays a soft click. Locking in wishes plays a single chime for the highest selected rarity. Common and forced orange head cards use one of five random brightness variants. Rare and legendary cards use their dedicated clips. Restoring a draft or updating another seat never triggers a selection sound.

## Match flow

1. [createGame](../src/gameState.ts) checks the 3–8 seat roster and draws one opening showdown with the same odds as later showdowns. Store the draw at `showdownReady` with reign zero, an empty Genie ID, zero hearts, zero Genieousness for each player and no prior winner. All seats compete without interference. After the normal winner banner and handoff, the winner starts reign one with two hearts and chooses the game. [Session](../src/session.ts) validates and copies state, starts the pausable clock and publishes per-seat views. Fresh games, demo scenarios and restored checkpoints use this path.
2. [Progression](../src/progression.ts) moves through game selection, twist selection, Ready and play. Only the Genie gets selection prompts. Both IDs persist for the reign. The TV preview shows the title and twist description. Phones center the animated game icon and ready button together against a static starry sky. For Playing the Ponies, every phone shows the masked Genie riding Epona and waving a hat. Keep the orientation hint below the button when needed. Reduced motion holds the icon in a still pose. All seats must be ready. Hold simulation time during the entrance, optional introduction, five-second countdown (except Playing the Ponies), result of at least five seconds and return flight. Omega Genie sets `introMs` to 1600. During the `intro` cue, `round.introElapsed()` reads the pausable presentation clock. It returns undefined outside that cue. Start the full countdown afterward without dimming the field or blurring the controls. Ready previews seek past the introduction and countdown. Play the matching foil sound on the host when the Genie shows the new finger count, including when reduced motion skips the fist.
   - In Bumper Balls, allow 1.8 seconds after the palace leaves for riders to land. With reduced motion, reveal each rider in place. Use the island clock on the TV and phones for the five countdown beats. Play each foil sound on the host without the hand or a dimming layer. Keep steering, shrinking and the metal ball cooldown paused until the count ends.
3. Accept minigame IQ adjustments only from the current live round. Floor IQ at zero, leave increases uncapped and ignore changes for the Genie and heads. A Genie win adds 5 to the active Genie’s `genieousness`. Subtract that updated total plus 5 per owned penalty copy from each human. A human win credits each human’s own `genieousness` as IQ under “Genieousness” and removes one heart. Apply the gain before the last-heart transition. Close the round before invoking cleanup or publishing results. Keep the actual signed changes after clamping, grouped by direction, cause and seat. Within gains and losses, use the order of first occurrence. A game can list priority gains in `gainOrder`. Killer Geen Black puts “Berries Deposited” first. Include the team penalty as “Humans lost”. Discard this breakdown after the round.
   - Show the winner for 5.1 seconds. Playing the Ponies and Async Chess show their final boards during this time. On a Genie win, bring in the [Results meter](../src/IqMeters.tsx) with the previous Genieousness total. Hover for one second, then count up over 800 ms using the same five high hits and lamp steps as a gain of 5 IQ. Hold the new total for one second. The final match victory shows the last +5 and the settled total.
   - After the Genie’s meter or the four-second TV heart-loss scene on a human team win, the [host recap](../src/iqRecap.ts) drops into view with starting IQ. Shake the whole field slightly at 250 ms. Finish the rebound at 500 ms, then hover for 1.5 seconds before the first gain or loss announcement. Announce gains before losses. Announce each cause 600 ms before impact, spacing consecutive announcements 1.9 seconds apart. Start the hold when the counters show the updated IQ. Hold for five seconds after “Humans lost” and two seconds for other endings, then return directly to the palace. With no changes, show the opening scores for 4.4 seconds including the entrance.
   - Hold the signed change on the digital counter for 800 ms for both gains and losses. Use the actual change per human and cause to select [results audio](../docs/art.md#results-sounds). Repeat clip 1 every 150 ms starting at impact for 1–5 points. For larger changes, play clip 2 once and advance the lamps in five steps at 0, 50, 150, 300 and 450 ms, matching its strikes to the nearest host frame. Share identical strikes across seats and pause playback with the recap.
   - Arrange the 100 lamps in 20 columns of five. Light one gold lamp per IQ up to 100, filling each column from the bottom up. Above 100, turn the first lamps green for the current pass. At 105, five lamps are green and 95 are gold. At 200, all 100 are green. At 201, the next pass starts with one green lamp. Show the full IQ after the signed change. Drive the presentation with the held clock. Pause for disconnects, keep phones on the winner and hold the choice deadline until the return flight ends. With reduced motion, show the board immediately, keep the same tally timing, update the lamps immediately and skip the shake and flash. Skip the recap on the last heart loss, for the showdown itself and on checkpoint restore.
4. If hearts remain, sample each player’s own game and side catalog without replacement. Winners get three slots, losers five. At zero IQ replace every slot for a headless human with a head. The Genie is exempt. A human who already has a head gets two picks from an ordinary offer. The [wish renderer](../src/wishes/index.ts) converts 20% of the non-space characters in each wish to Wingdings for players with an orange head, rounding to the nearest character across the name and description. Apply the same rule in the Wish Book.
5. Validate the seat, prompt ID, slot bounds, distinct draft indices and lock. On timeout complete each partial draft at random. Only selected IDs carry forward. Include the rare Brain Food wish in every human pool except for heads. Grant 10 IQ once at resolution, keep the ID for the Wish Book and tag votes, and never repeat the grant on restore. A forced head replaces the underlying effect. End immediately when every human has a head. Otherwise reveal the selections together, then increment the round number and return to Ready. When heads are awarded, hold the match clock for the host transformation before showing the summary or win. Restoring a checkpoint keeps the earned heads and skips the animation.
6. At zero hearts, skip the deal. Draw the showdown once and store its ID at showdown Ready. Release the former game’s wishes. After the four-second heart-loss scene, send the three-second showdown announcement to the TV and all phones. A disconnect pauses the announcement. Keep Ready locked until the palace returns. Restored Ready checkpoints and direct demos start at Ready. In [Penguin’s Arena](../src/arcade/penguins/match.ts), shuffle the human seats before assigning drop points. The outgoing Genie receives the public overhead view and cannot send gameplay inputs. In the other two games, the outgoing Genie gets one attack every eight seconds of active simulation, starting eight seconds in. The [arena](../src/showdown/index.ts) owns metal balls. The [race](../src/arcade/temple/match.ts) accepts one lane (−1, 0 or 1) from the outgoing Genie. On acceptance, the host immediately sends the same lane and impact tick reliably to all runners, with 90 ticks of warning at 60 Hz. The first snapshot after impact is reliable too. Each camera projects the drop from that runner’s position using their speed and remaining recovery time, including during the glide to a respawn. At impact the host checks each runner’s position, recovery and roll independently. The race also owns finish fractions and an equal draw among exact first-place ties.
   - During the race, include each rival’s motion and recovery in the runner’s snapshot. Keep their controls and pickups private. Interpolate those poses on the phone using the same ticks as the local runner. Each TV and phone view draws all visible rivals into one transparent canvas, then composites that canvas once at 30% opacity behind the pickups, warnings and local cat. Overlap never increases that opacity. Ghosts have no effect on the simulation.
7. Accept only a human winner. Keep each player’s Genieousness and add 10 to the winner’s total. Rebuild players from seat identity and masks, clear the selected game and twist, reset IQ and heads, and start the next reign at two hearts and round one. Show the new Genie before asking for a game.

### Game music

The [host player](../src/gameMusic.ts) decodes each soundtrack into an audio buffer and starts the selected game's loop at Ready. Keep the same playback position across the entrance, countdown and gameplay. Resume from the paused position after a disconnect. Fade out when the result banner appears and wait for the next Ready screen to start a new loop.

Playing the Ponies carries Baiana from game selection into the race. Penguin’s Arena plays Metallic Madness. Both use 32% volume and a 360 Hz low-pass filter through the entrance and any countdown, then play at full volume without filtering. The lobby uses the same muffled Baiana mix. Wish selection plays Sacred Springs at full volume.

Async Chess plays `async-chess.webm`, Omega Genie plays `omega-genie.webm` and Killer Geen Black plays `killer-queen-black.webm`. All three use 22% volume and a 1,400 Hz low-pass filter at Ready and through the countdown.

Bumper Balls uses the same mix with a five-bit quantizer on `lasvegas.webm`. Temple Run plays [Running Music](../assets/audio/temple-run/running.webm) with a two-second stereo reverb and an equal-power mix.

| Temple Run state | Volume | Low-pass cutoff | Reverb |
| --- | --- | --- | --- |
| Ready | 22% | 1,400 Hz | 50% |
| Cloud departure and countdown | 38% | 3,200 Hz | 20% |
| Gameplay | 55% | Off | Off |

All five games use the unfiltered track at 55% volume during gameplay.

### Ready previews

The Playing the Ponies preview shows three stretches of a flat race without hurdles, item wishes, a corner sticker or a Demo tab. The playable race defaults to hurdles when the setting is omitted.

The [preview player](../src/demo/preview.ts) cycles through three seven-second [examples](../src/demo/examples.ts) of the selected game and twist on the shared screen. Each example runs in its own silent session with standard settings, a synthetic roster, the active Genie mask and a separate random source. The bots exchange ordinary packets locally. No preview messages go to the room. The example clock can skip ahead to an action without advancing the match clock.

With reduced motion, show the game sticker and skip running examples. A showdown preview mounted during the return flight starts paused and plays once Ready appears. Pause playback when the match pauses or the tab is hidden. Freeze the picture as the palace leaves. Dispose of each example before the next one starts and release the last one when the playbill unmounts. When `round.silent` is set, skip host sound setup.

## Ownership and recovery

On the final Genie victory screen only, the host accepts `victoryTilt` samples and reliable `spin` taps from the active Genie for the current session. Keep the pose on the TV and out of saved matches. Drop stale tilt sequences and clear the tilt when the Genie disconnects.

The public TV view excludes private hands and inventories. A phone receives its own frozen choices and Wish Book. Player masks apply only to the current Genie. Game messages carry a round ID. For sequenced controls, [validate](../src/messages.ts) the current epoch and require a safe integer sequence newer than the last accepted sample in that stream. A malformed sample must never consume a sequence number. Continuous controls can use replaceable fast packets. Use reliable delivery for nonreplaceable actions and synchronization.

Disconnecting freezes clocks and cancels readiness. A returning player gets fresh initialization, their snapshot and any live resync. Reconnects reuse the running instance. Save [checkpoints](../docs/development.md#starting-and-resuming-a-match) only between rounds. Preserve decisions, drafts, locks, rendered text, remaining time, pending reveal, chosen showdown, handoff winner and each player’s nonnegative integer Genieousness. Restoring creates new routing IDs without reapplying a reward or rerolling. Host refresh ends an unsaved room.

## Playtest options

The [options file](big-orange-heads-options.json) holds starting IQ, choice timeout, per-game tuning and latency targets. [Validation](../src/options.ts) checks common values and delegates gameplay settings to each game. See [verification](../docs/development.md#verification) for builds, regression tests and real-device checks.

### Killer Geen Black

[The host](../src/arcade/geen/start.ts) advances the [simulation](../src/arcade/geen/simulation.ts) to the current round time at 60 Hz before each input and draw. Check loose berries at launch and after movement in each substep. Snap to an open hole when the squared distance between centres is at most 0.03 in arena units. Carrying a berry into the hive fills the nearest open hole. Resolve deposits before Fireball and dash hits within the same substep. Freeze the first result, leave the final frame visible and let the session handle the victory interval.

Use total seats minus three to index `minigames.geen.berryGoals`. Require six strictly increasing positive integer goals, each within the berry supply on that map. Respawn time is `7 + 23 × (workers − 2) / 5` seconds. Apply the owner's [wishes](big-orange-heads-game.md#killer-geen-black) at round start. Track a Worker’s kicked berry separately from a throw on the host. Either can interrupt a dash. Credit Bullseye once per thrown hit and charge each death once. The host applies Brain Dowery with the death cost. The session handles heads and the normal team loss.

Use the selected twist when offering, displaying and resolving wishes, calculating losses and validating restored choices. Validate both sides’ wish pools for every twist. Worker Wings unlocks Tailwind, Fast Fall and Endurance only for its owner. The Queen has unlimited flight except in Grounded. In Grounded she starts on the hive ledge with flight disabled. The host accepts Jump and ignores vertical aim, including during a midair dash.

The TV and phones use the same [renderer](../src/arcade/geen/render.ts). Only the host plays [sound effects](../docs/art.md#killer-geen-black). The host sends snapshots at up to 20 Hz during play and immediate reliable updates for input resets and results. Each snapshot includes the active Genie mask, twist, dash directions, available and maximum charges, burning berries, bomb sizes, filled hive hole indices and the public positions of players, loose berries, bombs and blasts. The [phone view](../src/arcade/geen/monitor.ts) interpolates motion between updates for up to 50 ms. Keep the entire 16:9 arena fixed in either orientation. Draw one triangle over the local player while alive. Fade labels that overlap the character without moving the touch targets. Capture each pointer in its starting half until release or cancellation. The left stick tracks both axes in flight and only horizontal movement on foot. The right half handles Dash for a flying Queen, Throw for a winged Worker and Jump on foot, with the corner button taking priority. Press feedback stays on the action disc or at the jump touch point. The public winged flag selects the Worker’s wing overlay and controls. The host counts airborne ticks for each winged Worker, applies overlapping flap forces and clears spent flaps on exhaustion or knockout. Only winged Workers see a flight meter. The TV shows the Queen’s dash and recovery states.

Each [phone](../src/arcade/geen/phone.ts) receives its own index and input epoch with the public field positions and timers. Send reliable action presses, jump releases and neutral movement. Send replaceable stick samples over the fast channel. Track action and steering sequence numbers separately. A late reliable action keeps its aim without restoring old movement. A ground dash locks the Queen’s horizontal facing at the press. Clear held controls and send a fresh reliable epoch at pause, resume, reconnect, death and respawn. Keep choice data, other seats’ epochs and player IDs out of controller frames.

### Playing the Ponies

Skip the countdown after the entrance. Accept one reliable pick per player from #1, #3 or #4. Humans can share a horse. The Genie privately picks the regular horse expected to finish last. Assign the Genie and all Genie wishes to #2 Epona. Show only the group count on the TV until all picks lock. Then show the backers under each horse’s number and mark the predicted last horse, including an unbacked horse. Wait for everyone without a timer or automatic picks. Ignore repeated or invalid picks. On reconnect, restore that seat’s choices or locked horse and any private prediction, then its live place and distance.

Run all four horses on the pausable round clock. Each draws a stride duration uniformly from 80% to 120% of `strideMs` (default 50 ms) at the start and every eight strides. Process strides in timestamp order across horses, even when one frame covers several steps. The Genie starts 1% of `trackUnits` per human ahead. Strength has no effect. Sprint doubles stride distance for the entire field.

When picks lock, roll once per copy of More Hurdles. Each draw below 0.8 adds a hurdle halfway along the longest gap between existing hurdles. Use the same layout for all horses and the TV throughout the race. After drawing opening paces, roll once for each hurdle for each regular horse, in bib order and then course order. Each draw below the horse’s jump chance clears the rail at normal pace. Use 50% plus 25 percentage points per copy of Clear the Rail, capped at 100%. Otherwise, the horse runs at half speed for one second from nose contact. This affects stride timing, splits and the finish. Each miss plays one bonk. Successful jumps are silent. At nose contact, active Nitro overrides the jump roll and breaks that lane’s rail with the same sound and debris as Epona. Record the outcome at contact so later boost changes cannot alter it. A smash skips the miss penalty and slowdown. Only Epona can trigger Shockwave. The horse flashes on the TV and on each backer’s phone while slowed. Use a steady dimmed sprite with reduced motion. Include the slowdown in updates and reconnects without rerolling.

Resolve the [race wishes](big-orange-heads-game.md#playing-the-ponies) when picks lock. Count each passive bonus independently using the highest copy count on that horse. Top Speed divides the minimum stride time by 1 + 0.15 times the copy count. Keep the slowest pace unchanged. Recompute stride deadlines at each impact, boost or expiry without drawing another pace. Measure shockwave range along the course when the Genie’s nose reaches a rail.

Each Nitro Boost or Banana Peel copy grants one private charge per race. Send the remaining count with each reliable press and include the targeted bib for a peel. Reject duplicate charges, invalid or finished targets, inputs during pauses and late actions. Drop a peel six meters ahead or halfway to the finish when closer than twelve meters. Additional nitro charges extend the burn. A slowdown refreshes its one-second timer. Reconnect restores remaining actions and current effects.

An unbacked finisher keeps its place but cannot end the race. Stop when a backed horse reaches `trackUnits` (default 640). Draw uniformly among backed horses crossing at the same instant. The finish and split times exclude selection time and follow the leading backed horse. Rank runners at the exact finish timestamp, including partial strides. If the predicted horse is last or tied for last among the three regular horses, subtract 5 IQ from each human once before settling the win, regardless of which side wins.

The TV follows one continuous lap from the stalls to the finish on the same straight. Each horse follows its own lane and faces its direction of travel. Interpolate between strides for display and final ranking. Draw the course at a fixed 87.5% scale and keep the status strip and results at full size. Follow the foremost running horse along the lane centerline. Point arrows from the leader toward the trailing horses and report gaps in meters, one meter per track unit. Ease back to the next running horse when an unpicked horse finishes. With reduced motion, keep the camera on the straight. Each bend has one original hurdle. Epona smashes through its lane at full pace. The host plays a wooden snap and explosion together at the broken rail. Show a fireball fading into smoke for 0.75 seconds. Use one stationary fading pose with reduced motion. The lower lamps show the winning side and bib. The board lists every horse’s place, name, pick count and distance.

## Networking

### Lobby and session lifetime

Display a QR code for the reachable LAN address and room with a Copy invite link button below it. Show the three-player minimum under Players. Provide a tap test that identifies the correct seat. Show the connected count and confirm removal of a player. A phone scans it, enters a display name and receives a stable player ID and a private way to rejoin its seat. Names are labels only. The host accepts a start from the shared screen or the first seat once all 3–8 players are connected and each has a unique Genie mask. On first connection, assign the first unused mask in picker order. Switching to an unused mask releases the previous one. Keep the current mask reserved through disconnection and reconnect until the seat is removed. Recheck eligibility after loading game options. Lock the roster when starting. Reject new seats during play. Keep the game in host memory. Reloading the host ends the session. Host controls allow restart with the same lobby or a return to the open lobby.

### Disconnect and resume

Pause play if any participant disconnects. Stop accepting gameplay inputs and finishes while paused. Preserve the remaining time for active choices. Notify running instances through `paused(true)` where needed. Each game suspends its own simulation and timers. Keep the host controls available.

Rebind the returning phone to its existing seat and invalidate its old connection. Restore the current prompt, draft and remaining deadline or remount its controller for the active round. After the controller is ready, call the active game’s optional `reconnect(playerId)` so it can resend private state via `round.send`. For example, Chess can send the board and the player’s remaining wait. Resume with `paused(false)` once everyone is connected and ready. Never restart the running game, reroll an offer or reinstall a wish on reconnect. For a phone-owned score, the game can resume from the last cumulative count it received or restore a retained local count. Replace the previous count instead of adding it again.

Pause all outstanding choice timers and interference cooldowns on the same match clock.

### Host delivery

Run the same Rust server on macOS, Linux and Windows. Package the executable with built browser assets, local type and credits, editable settings and launch instructions. Supply a one-line native packager. Smoke-test opening from a clean directory without a development server. Show the advertised LAN origin. Allow touch-only HTTP on trusted private Wi-Fi. For sensors, provide HTTPS with a certificate the phones trust and a name matching the QR URL. A self-signed development certificate can trigger warnings.

### Connection setup

1. The host creates a lobby on the Rust signaling server. A phone uses the lobby link in the QR code to reach that service.
2. The Rust server uses Axum’s WebSocket support to forward [WebRTC offers, answers and ICE candidates](https://webrtc.org/getting-started/peer-connections) between the host and each joining phone. Keep only short-lived connection and lobby information there.
3. The host opens two [data channels](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel) on the same peer connection for each phone. On a direct connection gameplay bypasses the signaling service. A reconnect can use the service again.
4. Prefer a direct local path. When direct pairing fails, offer a local WebSocket connection through the same Rust host. Label the route and measure it separately. Keep the same message validation, privacy and seat binding. Show an actionable retry if both routes fail.

### Choosing a channel

| Channel | Configuration | Use |
| --- | --- | --- |
| `reliable` (default) | Ordered with retransmission | Chess moves, horse picks, Genie attacks, confirmed choices, final scores and lifecycle messages. |
| `fast` (opt in) | `ordered: false`, `maxRetransmits: 0` | Replaceable values such as current tilt, aim or a cumulative count shown during play. |

Use fast delivery only when a later update can supersede a lost one.

### Connection recovery

Keep one active route per seat. Invalidate callbacks from failed or replaced attempts. Verify isolation between rooms, two tabs attempting one seat and a rejected late join. A local WebSocket fallback must preserve reliable actions and may drop obsolete progress under load.

### Portfolio multiplayer

The portfolio build uses Firebase anonymous authentication and Realtime Database in place of the LAN server. The shared browser owns the roster, game session and private seat credentials. The QR link identifies the room using a URL fragment. Each connection gets a new signaling session. The host checks the seat token before replacing a connection, including when the roster is locked. Direct WebRTC remains the preferred route. When it fails, the same packet protocol runs through per-phone Firebase paths. The host shows this route separately from direct connections. Internet access is required for hosted multiplayer.

## Real-device networking checks

1. Display the lobby QR code on the host. Start with three phones and repeat with up to eight. Give each phone a large button that immediately changes a matching area of the shared screen when tapped.
2. Show each phone’s connection status, selected route and application round-trip times on the host. Use WebRTC `getStats()` to inspect the selected candidate pair. Flag relay use and verify that traffic stays on the local network during the direct-path test.
3. Send rapid taps while streaming replaceable aim updates. Check that taps arrive once, stale samples are ignored and a reliable final total wins over late progress. Test disconnection and rejoining.
4. Measure application round trips by echoing small messages back to the sender. Aim for under 10 ms on a healthy local network. Measure actual touch-to-screen time separately by filming the phone and host display together at high frame rate. Report median and 95th percentile for each player count. Use the existing `testing` targets of 50 ms median and 80 ms at the 95th percentile.

These are playtest targets. Record measured results before deciding whether to investigate native hosting.
