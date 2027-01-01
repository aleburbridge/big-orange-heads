# Killer Geen Black playtests

Each [arena](../src/arcade/geen/maps.ts) has a central hive, two approaches and a continuous floor. Horizontal movement wraps at the sides. Each extra player adds two units of width at the same 16:9 aspect ratio. The eight-seat field uses the [reference scale](geen-physics.md). The six layouts are original to this game.

The [berry goals](../spec/big-orange-heads-options.json) follow total seat count, including the Queen. Every field starts with spare berries. A Worker can still finish if the Queen knocks some berries to the far side. The Queen needs all Workers down at once, so larger teams have longer [respawn delays](../src/arcade/geen/wishes.ts).

## Repeat the checks

Run from the checkout after installing the web dependencies.

```sh
npm test -- tests/geen-maps.test.ts
node scripts/geen-balance.mjs 300
node scripts/geen-balance.mjs 60 all
node scripts/geen-balance.mjs 40 all --wishes
```

- The [movement tests](../tests/geen-maps.test.ts) guide an unmodified Worker between each ordered pair of distinct platforms. They check the 1,264 routes in both Classic and Heavy Air. The tests also run three- and eight-seat rounds against an idle Queen, including a single dash in Bombs Away, at different delays between a snapshot and a bot decision.
- The [balance script](../scripts/geen-balance.mjs) takes a game count per arena and an optional twist ID. The default is `classic`. Use `pinball`, `heavy`, `bombs`, `overdrive` or `all` for the other runs. Add `--wishes` for two random wishes per seat, allowing repeats except for unique wishes. This samples builds independently of match rewards.
- The [test harness](../tests/geen-play.ts) runs the live 60 Hz simulation. Each [bot](../src/demo/geen.ts) sees its phone snapshot at 10 Hz and on input resets. Each seat starts after 12–35 ticks and acts every 6–10 ticks with independent timing. The Queen leads moving targets and dashes through exposed Workers. Workers prefer nearby berries and leave more distant ones to teammates who are closer. They jump past incoming dashes and throw at the hive or the Queen.
- By default seeds start at 2027 and increase by 9973 each game, rotating the Queen through all seats. The same seeds recur across twists and builds so the runs can be compared. The harness reports unfinished games at 120 seconds. Live rounds have no such time limit.

## Results

The Queen won 903 of 1,800 Classic rounds (50.2%) without wishes. All rounds finished. Each arena had 300 trials. Durations measure active play and exclude the countdown and victory screen.

| Seats | Arena        | Berries | Target | Respawn | Queen wins | Median length |
| ----- | ------------ | ------- | ------ | ------- | ---------- | ------------- |
| 3     | Canopy       | 10      | 3      | 7 s     | 48.7%      | 7.1 s         |
| 4     | Glacial Keep | 13      | 4      | 9.6 s   | 48.7%      | 6.2 s         |
| 5     | The Ruins    | 16      | 6      | 12.2 s  | 53.3%      | 9 s           |
| 6     | Amber Arches | 19      | 8      | 14.8 s  | 46.3%      | 7.1 s         |
| 7     | The Reef     | 22      | 9      | 17.4 s  | 53.0%      | 10 s          |
| 8     | Orbit        | 24      | 12     | 20 s    | 51.0%      | 10.9 s        |

The smaller twist checks used 60 games per arena without wishes and 40 with two wishes. The first 60 Classic seeds are also in the larger run. Every game finished. These Queen win rates combine all six maps.

| Twist      | No wishes | Two wishes each |
| ---------- | --------- | --------------- |
| Classic    | 47.2%     | 48.3%           |
| Pinball    | 50.3%     | 47.1%           |
| Heavy Air  | 47.2%     | 41.7%           |
| Bombs Away | 49.7%     | 48.8%           |
| Overdrive  | 53.6%     | 52.9%           |

## Checking the uneven matchups

The first six-seat layout gave the Queen 299 of 400 Heavy Air rounds. Moving the two lower pairs of ledges toward the centre brought that down to 228. The first version of Overdrive halved the cooldowns and gave the Queen 123 of 400 three-seat rounds. Cutting cooldowns by a third brought that up to 165. The Queen and Workers use the same rules on all six maps.

These additional trials use 400 seeds per setup starting at 50000033. Each cell counts Queen wins. All trials finished.

| Seats and twist | No wishes       | Two wishes each |
| --------------- | --------------- | --------------- |
| 3 · Overdrive   | 165/400 (41.3%) | 190/400 (47.5%) |
| 4 · Overdrive   | 206/400 (51.5%) | 245/400 (61.3%) |
| 6 · Heavy Air   | 228/400 (57.0%) | 196/400 (49.0%) |

Run each check again with `--wishes` to reproduce the last column.

```sh
node scripts/geen-balance.mjs 400 overdrive --seats=3 --seed=50000033
node scripts/geen-balance.mjs 400 overdrive --seats=4 --seed=50000033
node scripts/geen-balance.mjs 400 heavy --seats=6 --seed=50000033
```

These figures measure the bots. Tuning and verification use some of the same seeds. A human group can coordinate passes, camp near the hive, learn routes and vary its reactions. Try the setups above on real phones, rotating the Queen between players. Track who won, how many berries reached the hive and how many Workers respawned. A higher target gives the Queen more time to attack. A lower target makes each successful throw count for more.
