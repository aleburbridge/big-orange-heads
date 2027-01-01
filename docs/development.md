# Development workflows

These commands run from the source checkout. For an extracted release, use its [platform launcher](packaging.md) and skip the build steps.

For a new game or adaptation, follow [Implementing a minigame](minigames.md) from the first playable round through multiplayer verification.

## Local startup

Use Node.js 26 with npm, stable Rust with Cargo, and the [native build prerequisites](packaging.md). Check `node --version`, `npm --version`, `cargo --version` and `rustc --version`. From a clean checkout run the following.

```sh
npm ci
npm run build
npm start -- --http
```

- `npm ci` replaces `node_modules/`. Use it on initial setup or after dependency changes. Keep the npm and Cargo lockfiles consistent with intentional dependency edits.
- `npm run build` type-checks the app and TypeScript tests, then bundles the browser app into `dist/`. [The launcher](../scripts/start.mjs) only auto-builds when `dist/index.html` is missing. Rebuild after web edits, even when the server is already running. Open a fresh demo tab to load the new bundle.
- `npm start -- --http` runs the Rust server on loopback. Use the printed origin and append `/?demo`. For a busy port, use `npm start -- --http --port 0` and read the assigned port. Leave the server running for a play request. Stop a temporary test server you started when its checks finish.
- Plain `npm start` uses LAN HTTP for multiplayer. See [network modes and troubleshooting](network.md) for touch, trusted HTTPS, sensors and pairing. Avoid restarting a server with live players.
- For hot reload, run `npm start -- --http --port 18544` and in a second shell run `npm run dev`. Open the Vite URL. [The Vite proxy](../vite.config.ts) needs that backend for settings and signaling. Stop this development backend or change `TEST_PORT` before running transport tests.

## Mac development app

On macOS 13 or later, install the launcher from the repository root with Node.js, Rust and the Xcode Command Line Tools available.

```sh
node scripts/macos/install.mjs
open "$HOME/Applications/Big Orange Heads.app"
```

The app remembers the checkout you installed it from. To use a different checkout, quit the app and pass the project's absolute path to the installer. Reinstall after moving the checkout or changing the Node installation.

Opening the app runs the web build and Cargo's locked debug build, then opens the lobby in a Mac window. Allow local network access for phones on trusted private Wi-Fi. The server chooses a free port. **Play demo** opens a separate browser tab.

The Mac window starts muted on every launch and relaunch. Use the lobby speaker to turn music and game effects on for the current session. Phones and the separate demo tab use their own audio settings.

After editing the game, press **⌘R** and confirm **Rebuild and Relaunch**. This ends the room, rebuilds both parts and starts a new server. Players must scan the new QR code. Quit the app to stop its server. If the build fails, check `~/Library/Logs/Big Orange Heads.log` and select **Try Again** after fixing the error.

## GitHub Pages deployment

The [Pages workflow](../.github/workflows/pages.yml) builds and deploys the web game on every push to `main`. You can also [run it manually](https://github.com/aleburbridge/big-orange-heads/actions/workflows/pages.yml) on `main`. The portfolio links to the game at its existing URL. All game changes belong in this repository.

Run `npm run build:pages` to create `release/pages/` for [stuffbyalex.net/big-orange-heads/](https://stuffbyalex.net/big-orange-heads/). This build opens the multiplayer lobby. QR codes use `#join=<room>`, which keeps phone navigation on the same static page. The `?demo` route runs without Firebase. The local server build in `dist/` remains independent.

[Online pairing](../src/online.ts) signs each tab in anonymously and uses the shared screen's Firebase UID as the room key. The host keeps the roster and rejoin tokens in memory. [Database rules](../database.rules.json) let each phone submit its own join request and exchange messages with its host. Receivers delete delivered messages. Server-side disconnect handlers remove the room when the host exits. Keep the join link private to your group. Anyone with the link can request a seat until the host starts the game.

The Firebase project is `big-orange-heads-alex` on Spark. [Web configuration](../src/firebase.json) contains the public client settings. To update database rules, run `firebase deploy --only database --project big-orange-heads-alex` from this repository. Never include admin credentials in the browser build.

After installing Playwright Chromium, run `node tests/pages.mjs` for the solo game and `node tests/online.mjs` for an isolated live Firebase room with four simulated phones. To check the deployed version, run `node tests/online.mjs https://stuffbyalex.net/big-orange-heads/`.

## Verify the demo

Use [the solo controls](../README.md#solo-demo) for a quick check. The default route is `/?demo`. The actual Genie can change each match. For a requested role, read the label in **Play as** after the spin.

1. Check that the opener reaches Horse Race with all four seats. Switch players at Ready and verify the name on the embedded controller follows the selection.
2. In a disposable demo, press **I’m ready** and alternate the left and right hooves. Confirm that bots advance. Complete any offered choices and check that the next round replays Horse Race with the losing side’s chosen modifier. Check that the wheel lands on Horse Race again after the set and any showdown.
3. Try **New demo** and choose another opener. Check that the old board disappears, scores reset and the new controls respond. Close the demo and confirm the original multiplayer room and its seats are unchanged.
4. If browser access is unavailable, check the host page, referenced JavaScript and `/big-orange-heads-options.json` over HTTP. This only establishes that the assets are served. The browser selects the demo using the query string.

Open `/?demo=penguins` to play Penguin’s Arena. Try Grant and a human seat. Check that **I’m ready** opens the first-person view in landscape fullscreen. Verify the clock and knockback stay on the host and the player sees just the two sticks and crosshair during ordinary play. Press Escape on desktop to compare the embedded controller with the overhead field. Test sustained throws while turning, a missed throw, walking off the ice and the winner’s celebration. The [controller check](../tests/controller.mjs) simulates a denied fullscreen request with both relic tasks visible. The [multiplayer check](../tests/penguins.mjs) exercises two thumbs, reduced motion, rotation, fullscreen after reconnect, a decisive fall and cleanup. On a phone, try both auto-rotate and portrait lock. Check both thumbsticks near the cutout and home indicator, then verify normal orientation returns after the round.

Open `/?demo=temple` for the full Temple Run course. Check that each seat sees the same bends. Verify that only the Genie plays as Pikachu and that both roles see the translucent trail on phones when nearby. Check the entrance, roll, jump, hit, landing portrait and finish for both characters. Only the Genie phone should show the human runners together at 30% opacity, even when all seven occupy the same lane. Look for the level number above the green XP bar on both screens after the seventh orb and in the ending. Check that the thin bar under each name tracks race progress without a distance counter. Each new level should speed up only that runner. Jumping into arrows causes a hit while rolling clears them. Follow the XP trail across a side bridge, jump a lava stream and sidestep a growing anvil shadow. Check that the oak rails stop before gaps and lava. Watch the anvil turn as it drops past eye level, exposing its top before it breaks on a hit or miss. Reduced motion disables the turn. Check that lava pours from overhead and spills off the opposite edge. Take an arrow or anvil hit and watch the runner tumble and get back up as the red tint fades. Miss a bridge and a jump. The runner should start tumbling, then drop from above onto the surviving stone. Check for a small portrait above the landing lane on both screens. Controls should resume two seconds after impact, including on a crossing. Pause while the runner is off screen and check that the portrait resumes growing from its previous size. With reduced motion the red runner stays on the landing block. Stay beside an XP trail to check that missed orbs pass by without filling the bar. The [Temple Run browser check](../tests/temple.mjs) uses eight seats, real browser touch events, a missed obstacle and a reconnect. Allow time for the race to finish.

[The demo browser check](../tests/demo.mjs) runs inside [the full game test](../tests/play.mjs). It exercises all eight wheel games and Bumper Balls 64. Running `node tests/demo.mjs` alone only loads its exported helper.

## Verification

Choose checks for the affected paths. [Package scripts](../package.json) and [CI](../.github/workflows/server.yml) define the current commands.

| Change | Checks |
| --- | --- |
| Documentation | Resolve local links and anchors, compare commands with scripts and verify the described behavior. Run `git diff --check` and inspect new files separately. |
| Formatting | There is no npm lint script. Use `npx prettier --check src/demo src/gameState.ts` with the paths you changed. For Rust, use `cargo fmt --manifest-path server/Cargo.toml -- --check` with rustfmt installed. |
| Web app, rules or options | `npm run build` and `npm test`. Narrow a test run with `npm test -- tests/session.test.ts` or `npm test -- src/arcade`. |
| Rust lobby or server | `cargo test --locked --manifest-path server/Cargo.toml` for unit tests. `npm run test:server` also builds the debug binary and exercises eight browser controllers. |
| Host, phone, demo or game interaction | Build the web app and run `cargo build --locked --manifest-path server/Cargo.toml` before `npm run e2e`. Review screenshots under `test-results/`. |
| Cross-cutting changes | `npm run check` builds the web app, runs Vitest, tests and builds the server, then runs the full browser flow. |
| Native packaging | `npm run package:server` builds and smoke-tests a native bundle. Check the ZIP in `release/` against [packaging instructions](packaging.md). |

For browser checks, install Chromium once with `npx playwright install chromium`. Run the tests against disposable rooms. The network suite defaults to port 18544 (`TEST_PORT`) and game checks to 19545 (`GAME_TEST_PORT`). For fallback coverage, set `BOH_LOCAL_ONLY=1` for `node server/test-network.mjs` after the debug build. This uses loopback HTTP with WebRTC disabled.

For a quick check of the built phone UI, run `node tests/controller.mjs` after `npm run build`. The [controller checks](../tests/controller.mjs) serve `dist/` on loopback and send simulated lobby and game packets at three phone sizes. The full `npm run e2e` command runs these before the multiplayer checks.

Browser tests simulate players. Use the [physical device checklist](../spec/big-orange-heads-technical.md#real-device-networking-checks) for motion, microphone, real Wi-Fi latency and device recovery. Report device checks separately.

## UI studies

Open the [guidebook](ui-design.html#studies) directly from a checkout. The three studies work offline with no game server. The [Wish Book](wish-book.html) is a phone experiment. [Ready](host.html) captures a four-player example from the public host display. Its [Forum](host.html#forum) and [Cloud Palace](host.html#palace) views use the same markup, artwork and styles. They use local display fonts. Compare the exact type, real score changes and eight-player layout in the running game.

After changing the Ready markup or example data, refresh the checked-in scene from a fresh Pages build. Use the development dependencies and Playwright Chromium from the verification steps.

```sh
npm run build:pages
node scripts/print-host-study.mjs
node tests/design-guides.mjs
```

The [printer](../scripts/print-host-study.mjs) starts a temporary local preview and replaces only the marked scene in [host.html](host.html). Review the diff. Keep the study controls in the docs and the original styles in the game. For changes to the source sky cuts, [reprint the sky](art.md#cloud-palace) first.

For documentation edits alone, run `node tests/design-guides.mjs`. Compare the assembled and separated views. Check that the rope stays attached, the sign sits behind the cabinet, the clouds cover the frame at full tilt and a wish can still be selected with motion off. Follow the [table checks](ui-design.html#test) for readability at a distance and real phone input.

## Starting and resuming a match

Use [createGame](../src/gameState.ts) to generate a starting position from a roster and validated settings. The [runtime](../src/session.ts) supplies the game catalog, host display, private packet delivery and screen updates. Tests can also supply a clock and a random source.

```ts
import { createGame } from '../src/gameState'
import { Session } from '../src/session'

const initial = createGame(roster, options, runtime)
const match = new Session(initial, runtime)
match.start()

// At a stable point between minigames, after the current input or tick returns.
const saved = match.checkpoint()
match.dispose()

const resumed = new Session(saved, runtime)
resumed.start()
resumed.connections(connectedPlayerIds)
```

Construction validates and restores the supplied checkpoint without advancing time. The first `start()` initializes controllers and starts the clock unless the match is paused. Further starts do nothing. Connections, inputs and ticks only take effect during the running lifecycle. Disposal is final. Each subsystem owns the mutable state it restores, so a checkpoint can start multiple independent sessions.

Bind incoming controller messages and ticks to the new session. Supply the current set of connected player IDs when reconnecting a live roster. A checkpoint keeps the original settings, choices and elapsed game time. The restored session issues fresh routing IDs and sends each controller its private view. Use the new IDs on subsequent requests.

Checkpoints are trusted host data for the same game version. They can round-trip through JSON. The app keeps matches in memory and provides no automatic disk save or recovery after a host refresh. A phone reconnect during play uses the existing live session. Calling `checkpoint()` during play, during result settlement or after disposal throws.

The [equivalence test](../tests/equivalence.test.ts) runs two sets with the same decisions, time increments and random stream. One run stays live. The other restores from JSON at every intermission and several partially completed decisions. It compares checkpoints and draw counts after each step. Seeded runs also vary choices, timeouts, disconnects and winners. The [dependency check](../tests/architecture.test.ts) scans regular app modules for imports of demo code. For focused coverage run `npm test -- tests/checkpoint.test.ts tests/equivalence.test.ts tests/boundaries.test.ts tests/ownership.test.ts tests/legendary.test.ts tests/architecture.test.ts tests/demo.test.ts`.

## Building a Ready scenario

Use [readyScenario](../src/demo/scenario.ts) for a named starting position. It resolves seats and modifiers by name or ID, grants inventory through the ordinary award paths, schedules relics and validates the resulting checkpoint. The [Round 7 preset](../src/demo/midgame.ts) is available at `/?demo=midgame`.

Use `/?demo=showdown` for a settled `showdownReady` checkpoint. Play as Grant to test Pachinko or switch to a human before Ready to steer. The scenario uses regular session inputs. `npm test -- tests/succession.test.ts tests/showdown.test.ts` checks the match handoff and the live activity separately. The browser run plays four one-offs through the showdown and reconnects the Genie. Only settled states can be saved. Checkpoints are local to the build that created them.

```ts
const position = readyScenario(options, {
  game: 'horseRace',
  round: 5,
  set: 2,
  genie: 'Pip',
  score: { humans: 1, genie: 0 },
  players: {
    Grant: { wishes: ['leftmostWish'], relics: ['battleCry'], stats: { gold: 600 } },
    Olive: { hasOrangeHead: true },
    Pip: {},
    Peaches: {},
  },
})
```

Pass the position to `new DemoTable(screen, position, changed)`. A scenario specifies a starting position directly. Use a genuine checkpoint to reproduce the complete history of a particular deck, vote or timed attempt.

## Implementation notes

- The Rust process serves assets and brokers connections. The host browser owns match state. [Session](../src/session.ts) routes actions and coordinates the active minigame, [progression](../src/progression.ts) advances the match, and the [clock](../src/matchClock.ts) handles pause and restoration.
- Render the [shared view](../src/views.ts) returned by `session.view()`. It contains public scores and lock status. Only its `now()` function reads live time. Player snapshots carry their own seat’s choices and inventory. Treat these values as read-only. Live players own stat setters and create independent `PlayerState` records for serialization.
- [DemoTable](../src/demo/table.ts) accepts a normal match state and connects the session to a local controller. It keeps each seat’s latest private snapshot. Switching seats at Ready changes the displayed snapshot. All available seats commit together when the player presses **I’m ready**.
- [Demo bots](../src/demo/bots.ts) handle timing, voting and each game's controller messages. Add bot strategies here. The game and its minigames have no dependency on the demo. The [entry point](../src/main.tsx) supplies the lobby link and loads the demo screen on demand.
- The [bonus coordinator](../src/extras/host.ts) shares one attempt sequence and a notice per seat. [Relics](../src/extras/relics.ts) schedule tasks and expire boosts. [Popups](../src/extras/popups.ts) arbitrate the single offer and delegate purchases to [dragons](../src/extras/dragons.ts), bets to [wagers](../src/extras/wagers.ts) and timed play to [challenges](../src/extras/challenges.ts). Each subsystem validates its saved progress.
- Minigames read a snapshot of the roster. A call to `round.emit('hit', data)` reaches listeners as `minigame.hit`. Apply stat changes through the callback passed to `round.finish`. [Round effects](../src/roundEffects.ts) apply accepted changes to live stats. Wishes and bonuses use [adjustStat](../src/players.ts) for rewards so listeners receive the amount actually gained.
- [Wish behaviors](../src/wishes/behavior.ts) initialize and validate their own progress. Partner choices use the normal private decision path. A [Legendary claim](../src/wishes/deck.ts) removes the physical copy if present and excludes the design from all future draws in that match. See [Legendary tests](../tests/legendary.test.ts).
- When adding a game, implement the [game interface](../src/types.ts), choose its `bestOf` (1, 3 by default, or 5), register it in [the catalog](../src/catalog.ts), and check wheel labels, controller instructions, settings validation and bot support. Test cleanup on restart and reconnect.
- Keep runtime assets local. When changing collages, update [credits](art.md) and the [clipping register](clippings.json).
