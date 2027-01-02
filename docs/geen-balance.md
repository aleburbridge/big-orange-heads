# Killer Geen Black playtests

Each [arena](../src/arcade/geen/maps.ts) has a central hive, two approaches and a continuous floor. Horizontal movement wraps at the sides. Canopy retains its original size. For each Worker above two, reduce the corresponding original map’s area by another six percentage points. Orbit now has 70% of its original area. Both dimensions use the square root of the area factor to preserve the 16:9 aspect ratio. The [movement rules](geen-physics.md) and character sizes in world units stay the same. The six layouts are original to this game.

The [berry goals](../spec/big-orange-heads-options.json) are 5, 8, 12, 15, 18 and 20 for two through seven Workers respectively. The Queen occupies one additional seat. Every field starts with spare berries. A Worker can still finish if the Queen knocks some berries to the far side. The Queen needs all Workers down at once, so larger teams have longer [respawn delays](../src/arcade/geen/wishes.ts).

## Repeat the checks

Run from the checkout after installing the web dependencies.

```sh
npm test -- tests/geen-maps.test.ts
node scripts/geen-balance.mjs 300
node scripts/geen-balance.mjs 60 all
node scripts/geen-balance.mjs 40 all --wishes
```

- The [movement tests](../tests/geen-maps.test.ts) guide an unmodified Worker between each ordered pair of distinct platforms. They check the 1,226 routes in both Classic and Heavy Air. In Grounded, the Queen must reach and knock out a stationary target at each of the 27 Worker spawn points. The tests also run rounds on every map against an idle Queen, including a single dash in Bombs Away, rotating the delay between a snapshot and a bot decision across map sizes.
- The [balance script](../scripts/geen-balance.mjs) takes a game count per arena and an optional twist ID. The default is `classic`. Use `pinball`, `heavy`, `bombs`, `overdrive`, `grounded` or `all` for the other runs. Add `--wishes` for two random wishes per seat, drawing each from the eligible pool after applying any previous pick. A Worker must have Worker Wings before drawing a flight upgrade. This samples builds independently of match rewards.
- The [test harness](../tests/geen-play.ts) runs the live 60 Hz simulation. Each [bot](../src/demo/geen.ts) sees its phone snapshot at 20 Hz and on input resets. Each seat starts after 12–35 ticks and acts every 6–10 ticks with independent timing. The flying Queen leads moving targets and dashes through exposed Workers. In Grounded, the Queen runs and jumps between ledges and looks for horizontal dashes on the ground or in midair. Workers prefer nearby berries and leave more distant ones to teammates who are closer. They jump past incoming dashes and throw at the Queen. For a hive delivery they estimate the path of a base-speed throw from the latest phone snapshot. They carry the berry in if the predicted path misses the open holes.
- By default seeds start at 2027 and increase by 9973 each game, rotating the Queen through all seats. The same seeds recur across twists and builds so the runs can be compared. The harness reports unfinished games at 120 seconds. Live rounds have no such time limit.

## Smaller maps and longer respawns

With the updated layouts and 7–30 second respawns, `node scripts/geen-balance.mjs 8 all` completed all 288 rounds without wishes. The Queen won 275 (95.5%). This small sample uses eight seeds per map and twist. Human groups may play differently, especially when coordinating throws.

## Historical results

These trials predate the smaller maps, unlimited Queen flight, facing-based ground dashes and the Worker kick and flight wishes. They used the previous respawn times shown below. The current delay starts at 7 seconds for two Workers and adds 4.6 seconds per extra Worker, up to 30 seconds for seven. See the [current rules](../spec/big-orange-heads-game.md#killer-geen-black).

The Queen won 1,673 of 1,800 Classic rounds (92.9%) without wishes. All rounds finished. Each arena had 300 trials. Durations measure active play and exclude the countdown and victory screen.

| Seats | Arena        | Berries | Target | Respawn | Queen wins | Median length |
| ----- | ------------ | ------- | ------ | ------- | ---------- | ------------- |
| 3     | Canopy       | 10      | 5      | 7 s     | 84.0%      | 8.5 s         |
| 4     | Glacial Keep | 13      | 8      | 9.6 s   | 93.3%      | 8.2 s         |
| 5     | The Ruins    | 16      | 12     | 12.2 s  | 96.3%      | 10.7 s        |
| 6     | Amber Arches | 19      | 15     | 14.8 s  | 99.7%      | 8.6 s         |
| 7     | The Reef     | 22      | 18     | 17.4 s  | 96.3%      | 13 s          |
| 8     | Orbit        | 24      | 20     | 20 s    | 88.0%      | 13.8 s        |

The smaller twist checks used 60 games per arena without wishes and 40 with two wishes. The first 60 Classic seeds are also in the larger run. Every game finished. These Queen win rates combine all six maps.

| Twist      | No wishes | Two wishes each |
| ---------- | --------- | --------------- |
| Classic    | 92.8%     | 94.6%           |
| Pinball    | 90.0%     | 92.9%           |
| Heavy Air  | 92.8%     | 91.3%           |
| Bombs Away | 93.9%     | 93.8%           |
| Overdrive  | 91.7%     | 92.5%           |
| Grounded   | 85.0%     | 77.1%           |

Grounded varied most between The Ruins and Orbit. Without wishes the Queen won 59 of 60 games on The Ruins and 33 of 60 on Orbit. With two wishes per player she won 39 of 40 and 19 of 40 respectively.

## Interpreting the higher targets

The higher targets strongly favor the Queen in these simulations. The largest gap occurs with five Workers on Amber Arches. The Queen won 299 of 300 Classic games there. The median round ended in 8.6 seconds, shorter than the 14.8-second respawn delay.

The idle-Queen checks isolate navigation. Workers filled the hive on every map, both with no attacks and with one opening dash in Bombs Away. They use the same rules and berry targets as the competitive trials.

These rates describe scripted players. A human group can coordinate passes, guard the hive, learn routes and vary its reactions. Test on real phones with the Queen rotating between players. Track which side won, how many berries reached the hive and whether any Workers had time to respawn.
