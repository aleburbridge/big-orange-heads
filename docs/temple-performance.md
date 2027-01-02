# Temple Run renderer

## Replay a comparison

Use the [web development setup](development.md#verification) on macOS or Linux with Playwright Chromium and `ps`. Run from the repository root.

```sh
node scripts/profile-temple.mjs before --ref cea75a0 --shots
node scripts/profile-temple.mjs diagnosis --ref cea75a0 --assets --isolate --passes
node scripts/profile-temple.mjs optimized --ref fadccb1 --compare before
node scripts/profile-temple.mjs current --assets --passes
THROTTLE=4 node scripts/profile-temple.mjs slow-before --ref cea75a0
THROTTLE=4 node scripts/profile-temple.mjs slow-after
```

The [profiler](../scripts/profile-temple.mjs) builds the [seeded replay](../tests/templeReplay.ts) in memory. The optional Git reference supplies the Temple Run modules from that revision without changing the checkout. Keep the same dependencies, art, options and bot inputs for both runs. Both roles simulate seven runners. The phone paints one 480 × 854 view. The host paints seven 240 × 427 views at half the cadence. Each run warms up first and samples four one-second stretches through the race. Nothing is loaded into a live room.

Each run writes under `test-results/temple/<name>/`.

- The two role reports include Chromium process CPU time per frame, CPU usage as a percentage of one core, renderer resident memory sampled every 250 ms, JS heap usage and synchronous draw times. `overBudget` counts draws longer than 16.67 ms on the phone or 33.33 ms on the host. The timing pass has no profiling hooks. It excludes audio, cutaways, network traffic, layout of the game UI and bot decisions.
- `--assets` adds DevTools CPU profiles, groups `drawImage` samples by caller and ranks assets by both time and size. The KiB column estimates uncompressed RGBA for distinct surfaces used during this pass. Browser caches, GPU storage and typed-array scratch space can change total memory. A draw can include rasterization of earlier commands. Read the times as attribution clues.
- `--isolate` omits one material at a time during a shorter diagnostic pass and records mean draw milliseconds. Compare to both control passes. This deliberately changes the image.
- `--passes` repeats the timed race with one rendering pass omitted per trial. The two full-scene controls help distinguish savings from changes in system load. Costs overlap. For example, omitting posts also removes the fence geometry. The guards live only in a separate Vite build. Update their source anchors in the profiler if the guarded calls move.
- `--shots` captures twelve gameplay frames per role plus entrance, recovery, finish and collapse with both motion settings. `--compare before` captures the same frames in the new run and reports mean and maximum absolute RGB differences against the saved PNGs from `before`.

## Choosing the renderer for slower devices

At `cea75a0`, the final scenery copy accounted for 789 of 888 phone CPU samples in `drawImage` and 1,219 of 1,428 on the host. To separate the work queued before that copy, we measured whole passes. Omitting the posts, including their lights, saved 1.53 ms of host draw time. Omitting atmospheric effects saved 1.24 ms. Together these pointed to the following trials.

| Chromium 161 at 4× CPU slowdown                 | Phone mean ms | Host mean ms | Host p95 ms | Host draws over budget |
| ----------------------------------------------- | ------------: | -----------: | ----------: | ---------------------: |
| Baseline at cea75a0                             |          8.09 |        27.89 |        40.6 |                 34/120 |
| Cache fog, tint and runner shadow               |          6.33 |        21.28 |        29.9 |                  0/120 |
| Draw oak fences directly into terrain           |          7.05 |        22.87 |        32.1 |                  0/120 |
| Batch spark blending and simplify glow sampling |          7.01 |        23.48 |        33.1 |                  3/120 |
| All three together                              |          5.99 |        18.28 |        27.2 |                  0/120 |

These are single trials on the same Apple silicon Mac using software Canvas 2D. Caching gradients was the strongest individual change. Combining all three yielded the lowest host draw time. The [fence renderer](../src/arcade/temple/blocks.ts) samples the same projected oak faces in horizontal rows and vertical columns. It keeps a depth buffer for overlapping rails. Turning anvils still use the triangle renderer. The [lighting pass](../src/arcade/temple/world.ts) keeps torch sprites filtered, samples the soft glows and shadows directly, and preserves the original spark positions.

### Repeat measurements

These measurements compare the original renderer with the three optimizations at `fadccb1`, before the ghost layer. The phone replay at the time simulated a solo runner. The following figures are medians of three runs per build and role. CPU time covers all Chromium processes. RSS covers the renderers. The cached gradients add about 0.70 MiB of pixel storage on a phone or 0.41 MiB on the host. Total phone RSS increased by 2.3 MiB. The largest decoded sprite remains the 18.1 MiB cat sheet.

| Normal speed | CPU ms/frame | Draw ms/frame | Renderer RSS MiB |
| ------------ | -----------: | ------------: | ---------------: |
| Phone before |         6.72 |          2.64 |            163.6 |
| Phone after  |         6.53 |          1.96 |            165.9 |
| Host before  |        13.98 |          7.12 |            186.8 |
| Host after   |        12.91 |          5.64 |            186.8 |

With 4× CPU throttling, the median of the mean draw times fell from 8.09 to 5.16 ms on the phone and 27.89 to 17.69 ms on the host. Host p95 dropped from 40.6 to 26.1 ms. Across the three runs, 91 of 360 host draws exceeded 33.3 ms before the change and zero did afterward. Both phone builds stayed within the draw budget. A separate macOS WebKit replay measured 1.37 to 1.28 ms on the phone and 3.28 to 2.62 ms on the host. These are browser measurements. Physical device performance and frame delivery still depend on the rest of the game and the operating system.

The race, camera, canvas dimensions and update cadence are unchanged. The 40 comparison frames had mean absolute RGB differences of 0.25 on the phone and 0.27 on the host. The largest difference in any channel was 7 out of 255.

### Seven runners with ghosts

The final comparison replays the same seven runners in both builds. Each camera can now show six rivals. The [renderer](../src/arcade/temple/draw.ts) reuses a single transparent surface across cameras, draws matching poses at the same position once and copies only the occupied rectangle at 30% opacity. The [controller test](../tests/temple.mjs) compares the same lane empty, with one ghost and with two stacked ghosts. The two occupied images match pixel for pixel.

These are separate medians of three runs against `cea75a0` in Chromium 161 on the same Mac. CPU and memory columns use normal speed. Draw times and counts over budget use 4× CPU slowdown.

| View              | CPU ms/frame | Renderer RSS MiB | Mean draw ms | p95 draw ms | Draws over budget |
| ----------------- | -----------: | ---------------: | -----------: | ----------: | ----------------: |
| Phone before      |         6.27 |            163.7 |         7.27 |         8.7 |             0/720 |
| Phone with ghosts |         6.13 |            170.3 |         5.90 |         7.5 |             0/720 |
| Host before       |        13.61 |            186.7 |        22.86 |        32.2 |            22/360 |
| Host with ghosts  |        13.36 |            193.4 |        19.44 |        26.3 |             0/360 |

The largest gain was shorter drawing time under CPU pressure. Total process CPU changed little. Renderer RSS increased by about 7 MiB per role. The extra ghost surface accounts for 400 KiB on the phone or 178 KiB on the host. RSS includes browser allocations and all four seconds of saved replay snapshots. Live controllers keep only the most recent snapshot for interpolation.

## Earlier terrain work

Measurements on an Apple silicon Mac with Chromium 161 and software Canvas 2D. Figures are per rendered frame of the entire role. Timing and memory vary with system load. Use local comparisons for decisions.

| Trial                                                        | Phone CPU ms | Host CPU ms | Phone RSS MiB | Host RSS MiB |
| ------------------------------------------------------------ | -----------: | ----------: | ------------: | -----------: |
| Original renderer at 3a96a27                                 |         7.73 |       20.61 |         178.5 |        217.9 |
| Nearest filtering on the scenery canvas                      |         7.77 |       23.66 |         155.0 |        170.9 |
| Smaller block buffers and a single tint surface              |         7.27 |       19.95 |         172.1 |        210.6 |
| Packed terrain with batched fence posts and one tint surface |         5.94 |       12.56 |         163.5 |        186.8 |

Originally, the phone issued 97,931 deck draws, 66,706 river draws and 8,031 block uploads in 240 frames. Omitting deck, wall and river draws reduced host paint time from about 13.1 ms to 8.8 ms. The largest decoded sprite was the cat at 18.1 MiB. Reusing its tint buffer saved 20 temporary 272 × 272 canvases.

The [selected renderer](../src/arcade/temple/terrain.ts) projects the same scene into reusable pixels. It batches scenery and fence posts, splitting layers at lava crossings and the finish wall. This reduced the phone to 374 scenery uploads across 240 frames. The same input, simulation, camera, resolution and paint cadence remain in effect. Fine texture filtering and light overlap differ slightly. Mean absolute RGB differences across the 40 matched Chromium captures were 1.43 on the phone and 1.60 on the host on a 0–255 scale.

With 4× CPU throttling, mean phone paint time went from 16.54 to 8.44 ms and host paint time from 61.35 to 26.54 ms. Host p95 was still 39.4 ms, above the 33.3 ms frame budget. Throttling approximates CPU contention. Physical older phones and TVs still need device testing.

A separate macOS Playwright WebKit check showed why process CPU matters. Synchronous phone drawing increased from about 1.2 to 1.7 ms in repeated runs, while summed CPU time across the WebKit browser, content, networking and graphics processes fell from 11.0 to 6.5 ms per phone frame and 50.8 to 22.2 ms per host frame. These were separate samples using process CPU deltas from `ps`. The scripted profiler targets Chromium.
