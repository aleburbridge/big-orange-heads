# Big Orange Heads agent guide

Work from the repository root containing `package.json` and `server/Cargo.toml`. Check `git status --short --branch` first and preserve unrelated edits. Use [README.md](README.md) for player instructions and [development workflows](docs/development.md) for setup, checks and troubleshooting.

At the start of every new chat, after checking status, run `git pull --ff-only origin main` on `main` before starting the task. On another branch, stay on it and run `git pull --ff-only` against its configured upstream. If a safe fast-forward is unavailable, report the blocker and preserve local work. Do not stash, reset, rebase or create a merge commit to complete the startup pull.

## Core design principle

**Hide complex behavior behind simple, stable interfaces.** A reader should be able to explain how the application works by describing what each module owns, what it promises and how the modules interact, without reading their implementations.

- Keep decisions inside the module that owns them. If callers need to know its internal state or repeat its logic, reconsider the interface. See [module responsibilities](spec/big-orange-heads-technical.md#framework-scope).
- Before expanding a module’s scope, explain why the new responsibility belongs there and whether the existing modules can already do the job. Prefer a local change when it keeps the rest of the application simpler.
- Treat behavior that callers rely on as part of the interface, even when the types stay the same. Before changing it, identify affected callers, weigh the benefit against the cost of adapting them, and test the promises they depend on.
- Give additions and changes to game state the same scrutiny as interface changes. Identify the rule that needs the information, which module owns it and how long it matters. Prefer deriving a value from existing state when that preserves the same outcome. Consider how the change affects live play, validation and restoration.

## Interface design

**Use only the supplied [Steeplechase Face](assets/portraits/steeplechase.png) for human player portraits.** Keep the same face on human riders, boxers, badges and fallback art. Use the selected mask for the Genie. Do not generate or propose alternate human faces.

**Do not generate drawings.** Use drawings the user supplies or find existing artwork from a credited source. Prefer public-domain scans that fit the collage style. Verify reuse terms, show the original artwork with source links when offering options, and record the source and any crops in [art credits](docs/art.md) and the [clipping register](docs/clippings.json) when adding it to the game.

Use the [UI design guidebook](docs/ui-design.html) for game screens and mockups. Give every visible control a physical form. Cut irregular paper edges and keep the invisible touch targets stable. Limit on-screen instructions to the next action. Retain read-only information only when players need it to act, understand a consequence or stay oriented. Keep the artwork accessible and test reduced motion.

Sketch the main action, supporting objects and background at the intended viewing distance. Keep the host field clear during play. Compare the [Forum board](docs/host.html#forum) and [Cloud Palace](docs/host.html#palace) with the [phone study](docs/wish-book.html) and [motion curves](docs/motion.html). Use a reference for its construction and movement. Give each new screen its own composition. When the Ready scene markup changes, [refresh and check the studies](docs/development.md#ui-studies) with the same change.

Keep all Genie animations at **20 fps** on the host and phones, including mouse tracking, hands, jewels and trails. Keep the lamp still while smoke curls from its spout. Use [the shared timing helpers](src/genie/timing.ts) for canvas and CSS motion. Respect reduced motion and leave gameplay timing independent.

## 3D models

Use the **Blender CLI** for all model creation and updates, including mesh edits, simplification, materials, shape keys and export. Keep editable sources with the project. For the Genie, follow the [Blender workflow](docs/art.md#editing-the-genie-in-blender) and use the supplied Polygon Captain Falcon as the style and triangle reference. Regenerate the game portraits and check the animated and still views.

Follow the [mask style guide](docs/art.md#genie-masks). Use Bejeweled, Batman and Japanese Oni as references for broad four-sided panels and sharp silhouettes. Fit a faceted forehead jewel to every mask. Match the hands and gloves to the mask across the lobby, wheel, choices and Punching.

Apply masks only to the active Genie’s character. Check each lane and phone after a handoff. In Punching, show one masked boxer on the board and use the human boxer for every other seat. Reserve 3D gloves for the Genie. Human boxers use the [Spalding illustration](assets/portraits/spalding-glove.png) on Ready screens, controls and the board.

## When to clarify game design

**Ask the user before filling a substantial design gap.** Check the user's instructions, [game rules](spec/big-orange-heads-game.md) and [technical spec](spec/big-orange-heads-technical.md) first. If they leave a decision open or conflict, ask when the answer would introduce a mechanic or materially change player choices, strategy, balance or how someone wins. For example, if a new team minigame only specifies individual scores, ask how those scores determine the winning side.

- Explain the missing decision and how the options would affect play. Offer a recommendation when useful. Wait for the user's answer before implementing the affected rule or writing it into the spec. Continue independent work in the meantime.
- For minor implementation details, choose the simplest fair behavior without asking. For example, nearly simultaneous effects can resolve in the order the game already processes them, provided joining earlier gives no advantage. Players may notice or learn that order. That alone doesn't justify a new rule, extra state or special handling.

## Implementing minigames

Use the [minigame implementation guide](docs/minigames.md) when adding or adapting a game. Apply the checks relevant to the change.

- Build a playable path from Ready through the next match phase. Exercise both roles with ordinary controller messages. Keep the simulation, per-player timers, rendering and cleanup inside the game.
- Start every minigame round and showdown with a [countdown of at least 5 seconds](docs/minigames.md#time-the-countdown-and-victory-screen). End each with a victory screen visible for at least 5 seconds.
- For a supplied game, inspect the original HUD, controls, animation events and sounds alongside its rules. Reuse available artwork and cues. Adapt the same assets for new multiplayer elements. Keep the shared interface conventions around the game and scope visual overrides to its screens.
- Check the complete action on both screens, including missed input, impact, recovery and the final result. Test sustained input and listen for clipped or mistimed sounds. Lock the outcome before playing out the ending, then settle the round once.
- Check the smallest and largest supported rosters, a small phone, pause and reconnect. Verify wheel selection, demo bots and the transition out of play. Separate browser evidence from physical-device checks in the handoff.

## Match state and demo isolation

**A match can start from any settled state between minigames.** Fresh games, resumed games and demo scenarios all pass a [GameState](src/gameState.ts) to the same [Session](src/session.ts). A running minigame owns its simulation until it finishes. Leave mid-game simulation checkpoints out of scope.

- Treat a supplied checkpoint as reusable. Copy mutable data inside the module that restores it. Gameplay, disposal and a second restore must leave the input unchanged. Test the module directly as in [ownership tests](tests/ownership.test.ts).
- Construction prepares a session with frozen time. Call `start()` before delivering connections, ticks or input. Repeated starts do nothing. Only the running session advances play.
- When a mechanic changes what will happen later, its module must be able to restore that progress from plain data. Keep timers on the match clock and refer to players by ID. Rebuild listeners and runtime resources on startup without replaying decisions or rewards. See [checkpoint examples](docs/development.md#starting-and-resuming-a-match).
- Use `session.view()` for the shared display and send only the addressed controller’s snapshot over the wire. Keep `session.checkpoint()` private to the host. It contains hidden cards and other players’ choices. Keep live players, listeners and mutable match internals behind the Session interface.
- Keep validation with the module that owns the state. Use the same [progression rules](src/progressionRules.ts) to advance live play and validate saved phases, scores and victory. Reject inconsistent IDs, ownership, pending choices or deadlines before startup. When adding a phase, update [phase construction and saving](src/phases.ts) and [progression](src/progression.ts) together. Fresh and restored phases use the same entry path.
- Each Legendary design has one owner per match. Keep draw, discard, Genie offers and saved claims consistent in [the deck](src/wishes/deck.ts). [My Nakama](src/wishes/myNakama.ts) requires Legendary rarity and a different partner, so reciprocal chains cannot form. Keep the event bus independent of wish rules.
- Keep shared Genieousness and Humanity on the match. Derive the win target from `Game.bestOf`. A modifier can only affect the next round of that set. Check for a showdown after the last reward. Keep ordinary round scoring out of the showdown.
- [Showdowns](src/showdown/) return one human winner and ordered stat prizes. Keep ball motion, tokens, steering and private aiming inside the live activity. Validate and restore `showdownReady` and `handoff` using the normal checkpoint path. Test the [handoff](tests/succession.test.ts) separately from [physics and controls](tests/showdown.test.ts).
- Minigames report their own facts with `round.emit(name, data)`. Listeners receive `minigame.<name>`. Only the owning match module emits a scoring, wish or relic event. Apply round stat changes through the accepted finish callback.
- Put demo scenarios, tuning, seat switching, bot behavior and presentation in [src/demo/](src/demo/). Only [the application entry point](src/main.tsx) wires in the route and lobby link. The regular game must work with those entry points removed. Use ordinary controller packets and the public startup API. Keep demo flags and bot hooks out of match rules, minigames and shared components.
- Test changes to persistent behavior by saving mid-choice or mid-progress, round-tripping through JSON, disposing of the old session and continuing the new one. Compare outcomes with uninterrupted play using the same inputs, elapsed time and random draws. See [equivalence tests](tests/equivalence.test.ts).

## Run a solo demo

Treat requests such as “Launch demo mode”, “Let me play with test accounts” or “Let me play Genie Pachinko” as requests to open the playable demo. The game uses temporary seats. No account creation, passwords, phones or database setup are needed.

1. Reuse a running Big Orange Heads server for this checkout when possible. Otherwise follow [local startup](docs/development.md#local-startup) and run `npm start -- --http` for loopback only.
2. Open `/?demo` on the actual server origin in a separate tab, for example `http://127.0.0.1:8543/?demo`. **Play demo** in the lobby does the same. Keep any original host tab open. Reloading or navigating it away ends its room.
3. The opener is Horse Race. For another game, choose **New demo** and select the game. This resets the demo. At Ready, **Play as** switches between Grant, Peaches, Olive and Pip. The Genie is marked. Three bots handle the remaining seats.
4. For a playable handoff, leave **I’m ready** unpressed unless asked to play. Verify the four names, three ready bots and enabled controller button when browser access permits. Return the direct URL, selected player and first action. Distinguish a server response from a verified playable screen.

For a demo with wishes and relics already acquired, open `/?demo=midgame`. This [scenario](src/demo/midgame.ts) starts at Set 4, Round 7 with Grant ready for Horse Race against Pip. Grant has six wishes and both relics. Reload the link to reset this scenario.

For a Genie Showdown or Pachinko demo, open `/?demo=showdown` or choose **Bumper Balls 64** in **New demo**. Only the outgoing Genie plays Pachinko. For Pachinko, leave Grant selected with 46 balls. For the arena, select Peaches, Olive or Pip. Check the Genie label and selected seat before handing it over.

For a My Nakama demo, open `/?demo=nakama`. Grant chooses one other seat. After the reveal and vote, switch to that seat at Ready and use Battle Cry. Each completion gives Grant one permanent strength. Two completions cost Grant one IQ.

For a group using real phones, use [multiplayer setup](docs/network.md). The normal host is `/`. The QR code opens `/join/<room>`. Keep unencrypted LAN play on a trusted private network.

## Where to make changes

| Task | Start here |
| --- | --- |
| Host, controller and shared screen | [Routing](src/main.tsx), [Host](src/Host.tsx), [Controller](src/Controller.tsx), [Arena](src/Arena.tsx) |
| Demo and bot input | [Demo](src/demo/Demo.tsx), [scenario builder](src/demo/scenario.ts), [local seats](src/demo/table.ts), [bots](src/demo/bots.ts), [scenario tests](tests/demo.test.ts), [browser checks](tests/demo.mjs) |
| Starting and restoring matches | [GameState](src/gameState.ts), [Session](src/session.ts), [clock](src/matchClock.ts), [checkpoint tests](tests/checkpoint.test.ts), [boundary tests](tests/boundaries.test.ts) |
| Match rules and choices | [Progression](src/progression.ts), [phases](src/phases.ts), [prompts](src/prompts.ts), [wishes](src/wishes/), [bonus coordinator](src/extras/host.ts), [relics](src/extras/relics.ts), [popups](src/extras/popups.ts), [dragons](src/extras/dragons.ts), [wagers](src/extras/wagers.ts) |
| Shared and private views | [View builders](src/views.ts), [messages](src/messages.ts) |
| Player stats and round results | [Players](src/players.ts), [events](src/events.ts), [round effects](src/roundEffects.ts) |
| Minigames and tuning | [Implementation guide](docs/minigames.md), [contracts](src/types.ts), [catalog](src/catalog.ts), [arcade](src/arcade/), [motion](src/motion/), [settings](spec/big-orange-heads-options.json) |
| Pairing, reconnect and serving | [Browser transport](src/net.ts), [Rust lobby](server/src/lobby.rs), [HTTP server](server/src/main.rs) |
| Rules, visual assets and distribution | [Gameplay](spec/big-orange-heads-game.md), [technical spec](spec/big-orange-heads-technical.md), [art credits](docs/art.md), [packaging](docs/packaging.md) |

## Working agreements

- Work on `main` by default. Do not create a branch for a new chat. When asked to push, push directly to `main` without opening a pull request unless the user requests a different workflow. Leave the branch unchanged for read-only requests.
- **Commit changes locally as you work.** Group each change by purpose, keeping its implementation, tests and documentation together. Split independent changes when they can be reviewed or reverted separately. A small, focused task needs only one commit.
- Before each commit, run the relevant checks and review the staged diff. Include only your work on the task and preserve unrelated edits, including anything already staged. Use a concise message that describes the change. Push only when the user asks.
- Follow the existing strict TypeScript, React and Rust patterns. Keep per-frame work inside the game modules. Use [Prettier settings](.prettierrc) on touched web files and Rust formatting for Rust changes.
- Keep changes in source. Rebuild generated files as needed. Exclude `dist/`, `node_modules/`, Cargo targets, test output, release bundles, certificates and keys from changesets.
- Update affected instructions, settings validation and regression tests when behavior changes. Check the implementation against the relevant spec and flag unresolved discrepancies.
- Run checks proportional to the change using the [verification table](docs/development.md#verification). Review the diff and new files before handoff. In the final response or pull request, summarize the player-visible change, checks run, limitations and any steps needed to reproduce the result.

## Code Review Rules

- For a change in scope or behavior, ask what callers now need to know. Flag unexplained new responsibilities or changes to guarantees such as event order, timing, error handling and cleanup.
- Flag demo dependencies in regular game code and changes that affect real room membership, saved phone identities, multiplayer timing or scoring.
- Flag progress kept only in closures, lost deadlines, repeated random draws and duplicate payouts after restoration.
- Flag private choices sent to another seat, stale inputs accepted after a reconnect, or duplicate awards after a round ends. Preserve the host’s pausable clock and cleanup of timers, listeners and animation frames.
- Keep every game playable by touch when motion or microphone permission is unavailable. Keep microphone processing on the controller.
