# Big Orange Heads

Work from the checkout containing `package.json` and `server/Cargo.toml`. The host browser runs the match. Phones send inputs and receive private views. Rust serves the local game and connects players.

## Start here

1. Run `git status --short --branch`. Preserve unrelated work, including staged changes.
2. At the start of a new chat, run `git pull --ff-only origin main` on `main`. On another branch, stay there and run `git pull --ff-only` against its upstream. If a safe fast-forward is unavailable, report why and preserve the checkout. Never stash, reset, rebase or merge to force the pull.
3. Use `main` by default. Do not create a branch just for a new chat. Follow any worktree assignment for parallel work.

## Artwork

Keep only Markdown files with the lowercase `.md` extension under `docs/`. Put interactive UI studies in `studies/` and keep their media in `assets/`. Run `npm run lint-big-orange-heads` to check documentation and assets together.

All audio and art assets should be placed in `assets/`. Follow the [asset rules](assets/AGENTS.md) for paths and formats.

**Use the [Blender CLI](docs/art.md#editing-the-genie-in-blender) for all 3D asset work**, including imports, mesh and material edits, rigging, animation and rendering sprite sheets. Run Blender in background mode with a script. Keep editable Blender projects outside the repository and scripts in `scripts/`. Keep source notes and credits in `docs/`.

**Use only the supplied [Steeplechase Face](assets/sprites/portraits/steeplechase.webp) for human player portraits.** Keep the same face on human riders, badges and fallback art. Use the selected mask for the Genie. Do not generate or propose alternate human faces.

**Do not generate drawings.** Use drawings the user supplies or find existing artwork from a credited source. Prefer public-domain scans that fit the collage style. Verify reuse terms, show the original artwork with source links when offering options, and record the source and any crops in [art credits](docs/art.md) and the [clipping register](spec/clippings.json) when adding it to the game.

Apply masks only to the active Genie’s character. Check each lane and phone after a handoff.

## Find the relevant guide

| Task | Start here |
| --- | --- |
| Run or troubleshoot | [Local startup](docs/development.md#local-startup), [real phones](docs/network.md), [Pages](docs/development.md#github-pages-deployment), [native packages](docs/packaging.md) |
| Rules or tuning | [Gameplay](spec/big-orange-heads-game.md), [options](spec/big-orange-heads-options.json), [technical contracts](spec/big-orange-heads-technical.md#implementation-interfaces) |
| Add or adapt a game | [Minigame guide](docs/minigames.md), [catalog](src/catalog.ts), [demo bots](src/demo/bots.ts) |
| TV, phone or mockup | [UI guidebook](studies/ui-design.html), [host](src/Host.tsx), [stage](src/Arena.tsx), [controller](src/Controller.tsx). Refresh the [studies](docs/development.md#ui-studies) when Ready markup changes. |
| Art or 3D | [Art and credits](docs/art.md), [Genie masks](docs/art.md#genie-masks). Use the [Blender CLI](docs/art.md#editing-the-genie-in-blender) for all model work and keep editable sources outside the repository. |
| Match, wishes, rewards or transport | [Module responsibilities](docs/development.md#implementation-notes), [match checkpoints](docs/development.md#starting-and-resuming-a-match) |

## When to clarify game design

Check the request and specs first. If a gap or conflict would require inventing a mechanic or changing player choices, strategy, balance or win conditions, ask the user first. Explain the tradeoff and recommend an option when useful. Wait for the answer before implementing or documenting that rule. Continue independent work.

For minor details, use the simplest fair behavior. For example, existing processing order can settle simultaneous effects if joining earlier gives no advantage.

## Match state and demo isolation

- Keep interfaces small. Put rules, balancing, rendering and cleanup in the game or wish that owns them. Before expanding a shared interface, explain why, check callers and test the behavior they rely on.
- Derive values where possible. Each module validates and restores the state it needs for future play. Fresh games, demos and restored matches all use [GameState](src/gameState.ts) and [Session](src/session.ts). Checkpoint only between minigames.
- Keep scenarios, tuning overrides, seat switching, bots and demo UI in [src/demo/](src/demo/). Only [main.tsx](src/main.tsx) connects the route and lobby link. Use ordinary controller packets and the public session API.
- Apply the [round timing rules](docs/minigames.md#time-the-countdown-and-victory-screen) for every round and showdown. Allow at least five seconds each for the countdown and victory screen. Settle the result once.

## Run a solo demo

For demo or test-account requests, reuse a current server for this checkout or run `npm start -- --http`. Rebuild stale web assets first. Open `/?demo` on the printed origin in a **new tab**. Navigating or reloading the host ends its room.

Follow the [demo handoff](docs/development.md#leave-a-demo-ready-for-someone) for the requested role and first action. Leave **I’m ready** unpressed unless asked to play. For real phones, use [multiplayer setup](docs/network.md).

## Verify and commit

- Update affected specs, validation and regression tests. Follow existing TypeScript, React and Rust patterns. Use [Prettier](.prettierrc) and Rust formatting.
- Choose [checks by change](docs/development.md#verification). For web changes run `npm run build` and `npm test`. For documentation check links, commands and `git diff --check`.
- Review `git diff --cached`. Commit your changes locally in focused commits with related tests and docs. Exclude build output, dependencies, test artifacts, keys and certificates.
- Push only when requested. By default push directly to `main` without a pull request. Report the change, checks, reproduction steps and any gaps. Distinguish browser checks from physical-device testing.

## Code Review Rules

- Check caller contracts, event order, timing and cleanup. Flag demo code that changes real rooms, identities or scoring.
- Flag private data exposed to another seat, stale input after reconnect, lost deadlines, repeated random draws and duplicate rewards after restore.
- Check both roles, touch fallback, stable hit targets and reduced motion. Keep microphone processing on the phone.
