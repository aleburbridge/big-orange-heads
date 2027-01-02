# Temple Run renderer

## Replay a comparison

Use the [web development setup](development.md#verification) on macOS or Linux with Playwright Chromium and `ps`. Run from the repository root.

```sh
node scripts/profile-temple.mjs before --ref 3a96a27 --assets --isolate --shots
node scripts/profile-temple.mjs after --assets --isolate --shots
THROTTLE=4 node scripts/profile-temple.mjs slow-before --ref 3a96a27
THROTTLE=4 node scripts/profile-temple.mjs slow-after
```

The [profiler](../scripts/profile-temple.mjs) builds the [seeded replay](../tests/templeReplay.ts) in memory. The optional Git reference supplies the Temple Run modules from that revision without changing the checkout. Keep the same dependencies, art, options and bot inputs for both runs. The phone paints one 480 × 854 view. The host paints seven 240 × 427 views at half the cadence. Each run warms up first and samples four one-second stretches through the race. Nothing is loaded into a live room.

Each run writes under `test-results/temple/<name>/`.

- The two role reports include Chromium process CPU time per frame, CPU usage as a percentage of one core, renderer resident memory sampled every 250 ms, JS heap usage and synchronous draw times. The timing pass has no profiling hooks. It excludes audio, cutaways, network traffic, layout of the game UI and bot decisions.
- `--assets` adds DevTools CPU profiles and per-source draw and upload counters. The KiB column estimates uncompressed RGBA for distinct surfaces used during this pass. Browser caches, GPU storage and typed-array scratch space can change total memory. A draw can include rasterization of earlier commands. Read the times as attribution clues.
- `--isolate` omits one material at a time during a shorter diagnostic pass and records mean draw milliseconds. Compare to both control passes. This deliberately changes the image.
- `--shots` captures twelve gameplay frames per role plus entrance, recovery, finish and collapse with both motion settings. Compare matching PNGs between runs.

## Selection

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
