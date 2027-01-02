# Penguin’s Arena source notes

The user supplied a Penguins Arena installation. Paths below start at its `starter.fps` directory. The converted files in [assets/sprites/penguins](../../assets/sprites/penguins) have separate rights from the collage artwork. Confirm permission before redistributing game assets. The [kororā](#kororā-genie) has its own CC BY 4.0 attribution and rig notes.

## Flow of Ice

[flow.json](../../src/arcade/penguins/flow.json) preserves coordinates from `data/missions/map03.mis` in original units. The map uses four sets of data.

- **Coast.** Read `data/missions_terrains/08_flow.ter` as a version byte and a 256 × 256 grid of little-endian 16-bit heights in thirty-seconds of a unit. The grid starts at (−1024, −1024) with 8 units per square. Split squares along alternating diagonals and intersect the triangles with the water plane at 215. Join the resulting land with the top faces of `data/shapes/decors/glaciere.dts` in its initial pose, using the mission position and scale. This southern glacier supports the low-numbered drop points. Simplify the exterior to 0.28 source units and round to hundredths.
- **Spawns.** Keep the twelve numbered player drop points in order. Shuffle the contenders and spread them around the perimeter facing the center. Use points 5, 7, 11, 8, 12, 2, 3 and 4 in that order for eight players.
- **Pickups.** Keep the three original X and Y coordinates in the mission’s `SimGroup(Bonus)`. The Big Bomb, Gust of Clownfishes and Dynamite Fish correspond to `BdNgeante`, `rafaleAmmo` and `BdNexplosive`.
- **Paint.** After the heights, material index grid and eight length-prefixed texture names, read one byte per vertex per painted layer. Take columns 158–169 and rows 145–136, north first. The [lossless terrain map](../../assets/sprites/penguins/terrain.webp) stores the weights of snow1, snow4 and rock1 in RGB and the height above water normalized over 15 units in alpha. Encode with `cwebp -lossless -exact` to preserve weights at zero height. The [terrain material](../../src/arcade/penguins/terrain.ts) uses this final value to blend the snow into the southern shelf.

[Map coordinates](../../src/arcade/penguins/ice.ts) account for the 0.72 scale of the human models, then reduce horizontal distances to 80%. The whole floe stays at one playable height for horizontal aiming. The original glacier A–D meshes sit back from the edge in first person and are hidden overhead. The map stays fixed during the round.

## Characters and effects

`penguin.glb` packages the human penguin from `data/shapes/player/player.dts`, its skin weights and the idle, run, fire, hit, fall and dance sequences from the corresponding `sp_*.dsq` files. The conversion expands triangle strips, inverts Torque joint rotations and uses the original key times. The file also contains the crossbow projectile and four glacier meshes. The kororā wears the [Genie’s forehead jewel](#kororā-genie). The three human skins and hit expressions come from the player2–4 directories.

The phone uses the original portraits and crosshair from `client/ui`. The host plays `fire_bdn`, `impact_bdn` and `GuiPenguinDeath` for a throw, impact and elimination. The arena uses the supplied snow, rock, ice and blue water textures. The thumbsticks reuse `data/interiors/glace02.jpg` and `data/shapes/crossbow/neige.jpg`. The aim stick and sight both use `client/ui/crossHair.png`. The sight dims during reload by changing opacity. Build any additional textures from the supplied game assets and keep the source paths here.

## Kororā Genie

[Little Blue Penguin / Kororā](https://sketchfab.com/3d-models/little-blue-penguin-korora-8a58020139cf43bc821bfdfa01e13208) by [Auckland Museum](https://sketchfab.com/aucklandmuseum), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied GLB contains a static scan and its 1024 × 1024 diffuse texture. The converted file retains the source credit, licence and a record of the changes in `asset.extras`.

The [game model](../../assets/models/penguins/korora.glb) combines three batches into one skinned mesh with 18,000 triangles, down from 318,670. The matte material uses the original PNG unchanged. The bird stands 1.8 world units tall with its head straightened, facing −Z with +Y up.

Both feet pivot independently under `Root`. The pelvis (`Body`) carries `Head`, `FlipperL` and `FlipperR`. Left and right follow the bird, with left at −X. The scan joins each upper flipper to the torso at a different height. Skin weights follow those contours and blend along the surface across texture seams. The [game](../../src/arcade/penguins/korora.ts) poses the skeleton at runtime. The [jewel](../../assets/models/penguins/jewel.glb) attaches to `Head` with its gold setting tilted to fit the forehead. The setting uses the Genie’s faceted stone with Opal colors baked into the faces. The [Ready portrait](../../assets/sprites/penguins/korora.webp) shows a frame of the victory dance.

## Power-ups

The [power-up collection](../../assets/models/penguins/powerups/) comes from the supplied installation. [bonuses.glb](../../assets/models/penguins/powerups/bonuses.glb) contains the visible Torque meshes in their rest poses. The conversion unpacks triangle strips, preserves normals and UVs, centers each mesh and normalizes its longest dimension to one unit. On the double-sided dynamite details, normals from adjacent triangles replaced 28 zero-length normals. Each original texture is embedded unchanged. Ignore the texture alpha channel on the claws and egg. The game uses those channels for material effects.

| Mesh | Shape under `data/shapes/bonus/` | Texture in the same folder | Icon under `client/ui/` |
| --- | --- | --- | --- |
| Dynamite Fish (`dynamite`) | `BdNexplosive/BdNexplosive.dts` | `grenade.jpg` | `bonusdemo1.png` |
| Big Bomb (`bomb`) | `BdNgeante/BdNgeante.dts` | `mine.jpg` | `bonusdemo2.png` |
| Gust of Clownfishes (`burst`) | `BdNrafale/BdNrafale.dts` | `filet.jpg` | `bonusdemo3.png` |
| Clownfish projectile (`clownfish`) | `BdNrafale/poissonclown_p.dts` | `filet.jpg` | |
| Bear’s Claws (`claws`) | `griffes/griffesbonus.dts` | `griffes.png` | `bonusdemo4.png` |
| Sedna’s Egg (`egg`) | `invincible/invincibleBonus.dts` | `Bonus_invinciblee.png` | `bonusdemo5.png` |

The shared marker is `BdNgeante/fleche.png`. The effects from `data/sound` use Opus in WebM. The two burst particles are `data/shapes/particles/poisson1.png` and `poisson2.png`. The [active icons, marker and particles](../../assets/sprites/penguins) accompany the [sound effects](../../assets/audio/penguins). The two defensive items are unused on Flow of Ice.
