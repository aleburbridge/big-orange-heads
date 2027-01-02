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

The [publish workflow](../.github/workflows/publish.yml) numbers pushes to `main` starting at `v0.0.0`. Each push increments the last number once. The [Pages workflow](../.github/workflows/pages.yml) and native builds display the same number in the lobby. Reruns keep the number. Supply the existing version for a manual rebuild or set `VITE_GAME_VERSION` locally. Unnumbered development builds default to `v0.0.0`. You can also [run it manually](https://github.com/aleburbridge/big-orange-heads/actions/workflows/pages.yml) on `main`. The portfolio links to the game at its existing URL. All game changes belong in this repository.

Run `npm run build:pages` to create `release/pages/` for [stuffbyalex.net/big-orange-heads/](https://stuffbyalex.net/big-orange-heads/). This build opens the multiplayer lobby. QR codes use `#join=<room>`, which keeps phone navigation on the same static page. The `?demo` route runs without Firebase. The local server build in `dist/` remains independent.

[Online pairing](../src/online.ts) signs each tab in anonymously and uses the shared screen's Firebase UID as the room key. The host keeps the roster and rejoin tokens in memory. [Database rules](../database.rules.json) let each phone submit its own join request and exchange messages with its host. Receivers delete delivered messages. Server-side disconnect handlers remove the room when the host exits. Keep the join link private to your group. Anyone with the link can request a seat until the host starts the game.

The Firebase project is `big-orange-heads-alex` on Spark. [Web configuration](../src/firebase.json) contains the public client settings. To update database rules, run `firebase deploy --only database --project big-orange-heads-alex` from this repository. Never include admin credentials in the browser build.

After installing Playwright Chromium, run `node tests/pages.mjs` for the solo game and `node tests/online.mjs` for an isolated live Firebase room with four simulated phones. To check the deployed version, run `node tests/online.mjs https://stuffbyalex.net/big-orange-heads/`.

## Verify the demo

### Leave a demo ready for someone

Open the requested [solo preset](../README.md#solo-demo) in a separate tab on the [local server](#local-startup). Leave the original host tab and room untouched. Demo seats are temporary and need no accounts.

- At Ready, check the four seats, three ready bots and the enabled **I’m ready** button. Watch the TV demo change examples after seven seconds. Check that the phone centers the animated game icon and button together in both orientations. Use **Play as** to select the requested role. For a full reign, leave Grant ready to compete for the first Genie spot.
- At `/?demo=penguins`, Peaches starts as a contender. Choose Grant to watch the ice without controls.
- At `/?demo=showdown` or `/?demo=temple`, Grant controls outgoing Genie attacks. Choose any other player to compete.
- Leave the game waiting for the player. Report the direct link, seat and next action. If browser access is unavailable, check the host page, its JavaScript and `/big-orange-heads-options.json` over HTTP and report only that the assets are served.

### Playtest Playing the Ponies

Open `/?demo`. Check that the Genie rides Epona on the TV and Genie phone. Go straight from the entrance to untimed picks on both screens. As a human, back a regular horse. As the Genie, predict which regular horse will be last. When everyone has picked, the field should run automatically. Check that a correct prediction costs each human 5 IQ even when the humans win. On a Genie win, a correct prediction should cost each human 40 IQ at default settings (30 team, 5 horse, 5 prediction), plus 2 per missed fence and 5 per slip, down to zero. Listen for a bonk on each miss and look for a one-second slowdown with a flashing sprite. Each Genie impact should throw wood and a fireball with a crack and explosion. Check the stationary blast and steady dimming with reduced motion.

Open `/?demo=head` to start at Grant’s forced wish. Choose any card and tap **Take this wish** to watch the transformation. Check the new portrait on Grant’s phone and Ready ticket.

Open `/?demo=midgame` to test the personal buttons. As Grant, spend two nitro charges and aim both peels at unfinished horses. Check that each button counts down separately. Olive can throw a peel at her own horse to trigger Banana Boost. As Pip, watch for a shockwave at each rail. Compare the direction arrows and distances as horses fall out of view. The zoom should stay fixed.

### Playtest a reign

1. Open `/?demo=reign`. Play the opening showdown. Verify that every player competes and that the winner gets the first game and twist choices. Play both roles by switching seats between rounds. Check the shared Ready objective, countdown and winner, then compare the private choices with the shared reveal.
2. Try `/?demo=midgame` to check the two-pick offer and stacked wishes. Confirm that a timeout preserves a partial selection.
3. Try all three showdowns. In Penguin’s Arena, play as Peaches and switch to Grant in a new demo to check the spectator view. In the other two games, play as Grant and wait eight seconds to interfere. In Temple Run choose Left, Center or Right. Check that the anvil falls in that lane on every track, even when one runner is behind. In Bumper Balls aim at the island. Repeat as Peaches to try a roll or the steering stick.

## Verification

Choose checks for the affected paths. [Package scripts](../package.json) and [CI](../.github/workflows/server.yml) define the current commands.

| Change | Checks |
| --- | --- |
| Documentation | Run `npm run lint-docs` to check that every file under `docs/` is a regular file with a lowercase `.md` extension. Resolve local links and anchors, compare commands with scripts and verify the described behavior. Run `git diff --check` and inspect new files separately. |
| Formatting | Use `npx prettier --check src/demo src/gameState.ts` with the paths you changed. For Rust, use `cargo fmt --manifest-path server/Cargo.toml -- --check` with rustfmt installed. |
| Assets | Run `npm run lint-assets` to check the [asset rules](../assets/AGENTS.md) across all files in `assets/` and tracked or unignored files elsewhere. See the [repository linter](#repository-linter) for combined checks and tests. |
| Web app, rules or options | `npm run build` and `npm test`. Narrow a test run with `npm test -- tests/session.test.ts` or `npm test -- src/arcade`. Use `npm run coverage` for V8 statement, branch, function and line coverage across TypeScript and TSX under `src/`, including files the tests never load. |
| Rust lobby or server | `cargo test --locked --manifest-path server/Cargo.toml` for unit tests. `npm run test:server` also builds the debug binary and exercises eight browser controllers. |
| Host, phone, demo or game interaction | Build the web app and run `cargo build --locked --manifest-path server/Cargo.toml` before `npm run e2e`. Review screenshots under `test-results/`. |
| Cross-cutting changes | Run `npm run check` to build both targets and run Vitest, Rust, transport and browser checks. The [runner](../scripts/check.mjs) starts each check as soon as its dependencies are ready. |
| Native packaging | `npm run package:server` builds and smoke-tests a native bundle. Check the ZIP in `release/` against [packaging instructions](packaging.md). |

For browser checks, install Chromium once with `npx playwright install chromium`. Run the tests against disposable rooms. The network suite defaults to port 18544 (`TEST_PORT`) and game checks to 19545 (`GAME_TEST_PORT`). For fallback coverage, set `BOH_LOCAL_ONLY=1` for `node server/test-network.mjs` after the debug build. This uses loopback HTTP with WebRTC disabled.

The [audio asset test](../tests/audioAssets.test.ts) checks WebM and Opus headers during `npm test`. Run `node tests/gameSound.mjs` to decode the effects and check every game soundtrack without starting a match. For WebKit, install it with `npx playwright install webkit` and run `node tests/gameSound.mjs --webkit`. [DO_NOT_DELETE_HUMAN_REQUESTED_GAME_SOUND](../tests/gameSound.mjs) renders the host mix offline and measures its output at Ready, during the entrance, in play, on pause, after resume and after disposal. Both `npm run e2e` and `npm run check` run the Chromium version.

Run `node tests/roundContracts.mjs` for a focused Chromium check of every registered game. This test runs the production session and phone controllers with a simulated clock. It checks countdown timing, private snapshots, reconnects, completion and teardown. Both `npm run e2e` and `npm run check` include it.

Time the whole suite with `time npm run check` in a POSIX shell after installing dependencies and Chromium. A fresh Rust build takes longer. This command omits Rust debug symbols by default and keeps debug assertions. The coverage report measures Vitest separately from the Rust and Chromium runs.

For both `npm run check` and `npm run e2e`, set `CI=true` to reproduce the GitHub Actions schedule locally. The browser suites run one at a time, and the demo starts after the phone checks. This gives each suite more rendering time on shared runners.

For a quick check of the built phone UI and demo, run `node tests/controller.mjs` after `npm run build`. The [controller checks](../tests/controller.mjs) serve `dist/` on loopback and exercise portrait and landscape input with simulated packets. The [demo](../tests/demo.mjs) checks a three-seat Killer Geen Black countdown, the head reveal and the signed IQ changes after a horse race. `npm run e2e` runs these alongside a [three-phone race](../tests/play.mjs) on the Rust server, including disconnection, rejoining, draft recovery and the next Ready screen. Playwright advances the browser clock after observing each phase. The [session tests](../tests/session.test.ts) check the timing boundaries.

For Async Chess, [compare startup and active boards](chess-performance.md). For Temple Run rendering changes, [replay and profile the same race](temple-performance.md) on phone and host canvases.

Browser tests simulate players. Use the [physical device checklist](../spec/big-orange-heads-technical.md#real-device-networking-checks) for real Wi-Fi latency and device recovery. Report device checks separately.

## Repository linter

Run `npm run lint-big-orange-heads` to check the working tree or `npm run lint-big-orange-heads -- --staged` to check the proposed commit. The [Rust linter](../scripts/lint-big-orange-heads/src/main.rs) runs both `lint-docs` and `lint-assets` and reports failures from either check. The individual npm commands in the table above run the same checks separately. Run `cargo test --locked --manifest-path scripts/lint-big-orange-heads/Cargo.toml` to test all three commands.

`npm ci` runs `npm run prepare` to point Git at the tracked [.githooks directory](../.githooks/pre-commit). This setting applies to all worktrees of the repository. The hook checks the full Git index with `node scripts/lint-big-orange-heads.mjs --staged`. Either check can block a commit. The asset check also inspects the entries directly under `assets/` on disk, including empty directories and ignored files. If you already use custom hooks, the installer preserves them. Call `.githooks/pre-commit` from your pre-commit hook and propagate its exit status.

Run `npm run lint-docs` to include untracked and ignored files in the working tree under `docs/`. Keep notes and credits there as Markdown. Put media in [assets](../assets/AGENTS.md), interactive examples in [studies](../studies/) and machine-readable crop metadata in the [clipping register](../spec/clippings.json).

## UI studies

Sketch the main action and background at the intended viewing distance. Keep the host field clear and each control recognizable as a physical object. Use irregular paper edges with stable touch targets. Show the next action and only the context needed to act, see the outcome or stay oriented. Check focus, accessibility and reduced motion.

Open the [guidebook](../studies/ui-design.html#studies) directly from a checkout. Use the studies for construction and movement, giving new screens their own composition. The three studies work offline with no game server. The [Wish Book](../studies/wish-book.html) is a phone experiment. [Ready](../studies/host.html) captures a four-player example from the public host display. Its [Forum](../studies/host.html#forum) and [Cloud Palace](../studies/host.html#palace) views use the same markup, artwork and styles. See [motion curves](../studies/motion.html) for timing. The studies use local display fonts. Compare the exact type, real score changes and eight-player layout in the running game.

After changing the Ready markup or example data, refresh the checked-in scene from a fresh Pages build. Use the development dependencies and Playwright Chromium from the verification steps.

```sh
npm run build:pages
node scripts/print-host-study.mjs
node tests/design-guides.mjs
```

The [printer](../scripts/print-host-study.mjs) starts a temporary local preview, updates the marked scene in [host.html](../studies/host.html) and captures the race canvas as an [offline still](../assets/sprites/host-preview.webp). It also exports the [scoreboard layers](../assets/sprites/host-forum.svg) and [perk icon](../assets/sprites/host-perk.svg) as SVG. Review the diff. Keep the study controls in `studies/` and the original styles in the game. For changes to the source sky cuts, [reprint the sky](art.md#cloud-palace) first.

For edits to the UI studies alone, run `node tests/design-guides.mjs`. Compare the assembled and separated views. Check that the rope stays attached, the sign sits behind the cabinet, the clouds cover the frame at full tilt and a wish can still be selected with motion off. Follow the [table checks](../studies/ui-design.html#test) for readability at a distance and real phone input.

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
Persist outcomes, deadlines, private hands and drafts as plain data. The [session tests](../tests/session.test.ts) check fresh routing IDs, isolation, pause and exactly-once results. The [demo tests](../tests/demo.test.ts) exercise simulated seats.

## Building a Ready scenario

Define each game’s presets, bot factory, examples and tuning in [demo definitions](../src/demo/definitions.ts). [Scenario construction](../src/demo/scenario.ts) builds the menu from the game catalogs. The [seat session](../src/demo/seats.ts) routes packets for both the interactive table and the silent previews. Each preview owns its clock and random source. Begin with the same roster and settings as a fresh game. Replace the choice phase and offers with a Ready checkpoint, supplying a valid game and twist. For a showdown, set zero hearts, a human round win and the chosen showdown ID. Pass the checkpoint to [DemoTable](../src/demo/table.ts). Bots use ordinary phone packets. Only [main.tsx](../src/main.tsx) routes to the demo.

## Implementation notes

- [Session](../src/session.ts) owns transport, the pausable clock and the one live game. [Progression](../src/progression.ts) owns selections, IQ, hearts, reveals and succession.
- [Views](../src/views.ts) separate the TV from private phone data. [Prompts](../src/prompts.ts) validate slots and fill incomplete drafts. [Wishes](../src/wishes/index.ts) render each offer once.
- The [catalog](../src/catalog.ts) combines regular games and showdowns for the UI, music player and controller routing. Regular games own their twists and stackable effects. See [implementation interfaces](../spec/big-orange-heads-technical.md#implementation-interfaces).
