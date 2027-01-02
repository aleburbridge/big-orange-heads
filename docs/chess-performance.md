# Async Chess performance

Use the [development setup](development.md#verification) with Playwright Chromium and `ps` on macOS or Linux. Run each comparison separately from the repository root.

```sh
node scripts/profile-chess.mjs before --ref 2c66e11 --assets --isolate
node scripts/profile-chess.mjs colors --ref 2c66e11 --flat
node scripts/profile-chess.mjs filters --ref 2c66e11 --flat --unfiltered
node scripts/profile-chess.mjs after --assets
THROTTLE=4 node scripts/profile-chess.mjs slow-before --ref 2c66e11
THROTTLE=4 node scripts/profile-chess.mjs slow-after
```

The [profiler](../scripts/profile-chess.mjs) builds the [replay](../tests/chessReplay.js) in memory. The optional reference supplies the chess logic, model loader and CSS from Git without changing the checkout. The host gets twelve inputs over five seconds. A separate human phone receives the corresponding board updates. Both start with eight seats and An Army of Pawns. Each run checks the ending position and saves three matching angles per role under `test-results/chess/<name>/`.

- Startup covers mounting the board through model display and two animation frames. It excludes module loading. Play starts after a 600 ms warmup. Audio, networking, bots and the wider match UI are excluded.
- CPU sums process time across Chromium. 100% represents one core. RSS samples renderer resident memory every 100 ms. The report includes JS heap use and frame intervals. Throttling simulates main-thread contention and adds CPU overhead of its own.
- `--assets` records a separate startup CPU profile, board and piece counts, rotation counts and estimated raw RGBA bytes per unique image. For the original renderer it counts draws and triangles by model. Encoding time includes waiting for queued GPU work. These figures help attribute costs and do not measure GPU memory.
- `--isolate` repeats play with one effect hidden at a time between two controls. These deliberately incomplete images are for diagnosis only.

## Decision

The original loader issued 528 draws across eleven strips, even when only eight models were visible. The king alone submitted 105,600 triangles. All strips together represented 12.9 MiB of RGBA pixels. The board image added 9.8 MiB for two nearly uniform colors. Disabling live shadows and rotation separately reduced host CPU use. Removing the rotation would change the appearance of White and Identity Theft.

Measured on Apple silicon in Chromium 161 with software rendering. Original and selected rows use medians of three runs. Intermediate trials are single samples. Compare runs on the same machine since background activity and CPU scheduling affect results.

| Trial                                  | Startup CPU ms phone / host | Play CPU % phone / host | Play RSS MiB phone / host |
| -------------------------------------- | --------------------------: | ----------------------: | ------------------------: |
| Original                               |                 3658 / 3677 |             31.6 / 36.9 |                 195 / 218 |
| CSS board colors                       |                 3656 / 3698 |             28.1 / 35.3 |                 175 / 192 |
| Colors and no live shadows             |                 3637 / 3673 |             28.4 / 28.0 |                 171 / 187 |
| Colors and Blender strips with shadows |                    75 / 100 |             25.0 / 29.3 |                 142 / 162 |

The [selected renderer](../src/arcade/chessModels.ts) loads only the required angles. Ordinary black pieces use one 64 × 80 image each. Six turning strips and two stills require 5.7 MiB of raw pixels for the opening board. The [Blender printer](art.md#async-chess) preserves the camera, 48 poses and 4.8-second turn while including the shadow in each pose. Lighting and antialiasing differ slightly. The mean absolute RGB difference across three matched board captures was 1.71 on the phone and 1.48 on the host on a 0–255 scale.

With 4× CPU throttling, board startup fell from 792 to 112 ms on the phone and 794 to 107 ms on the host. The desktop browser sustained about 60 frames per second even before the change. Physical older devices remain untested.
