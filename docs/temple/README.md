# Temple Run media

The video `rapidsave.com_fihhhhhhhhhh_runnnnnnnnnnn_pawcore-yxqpiuwdviai1.mov` supplies the cat, the cutaways and part of the audio. The live race uses the supplied Minecraft 26.2 artwork and sound effects. Keep the MOV and full game files outside the project. These materials are separate from the public-domain collage collection. Confirm rights before sharing or publishing builds that include them.

- [The cat sheet and sticker](cat.md) use isolated frames, including the forward run, roll, sideways jump and landing.
- The [26.2 textures](../../assets/sprites/temple/26.2/textures/) preserve the supplied folder structure. The [material builder](../../src/arcade/temple/worldTextures.ts) follows the 26.2 lava animation metadata. Still lava plays frames 0–19 then 18–1 at two ticks per frame. Flowing lava loops forward at three ticks per frame. The [renderer](../../src/arcade/temple/draw.ts) uses the projectile’s side view, the salmon item and the original HUD sprites. The [orb renderer](../../src/arcade/temple/art.ts) tints the grayscale XP sprite green through yellow. Both screens fill the supplied XP bar with each runner’s progress.
- [The silent cutaways](../../assets/sprites/temple/scenes.webm) join the arrival from 0–2.4 seconds to the ending from 12.6 seconds onward. FFmpeg encoded both at 30 fps in VP9 WebM. Human runners use the filmed entrance and play the filmed ending on the host and winning phone only after the result is locked. The outgoing Genie sees each runner’s progress and lane on a separate screen and selects a lane to strike on every track. Under reduced motion or if video is unavailable, the game renders the same events with sprites. All steering, pickups and collisions occur on the [live course](world.md).
- [The clip audio](../../assets/audio/temple/cues.webm) supplies the original opening and finish, along with rolls, jumps and falls. The player hears effects for their own runner.
- [The new effects](../../assets/audio/temple/effects.webm) come from the supplied Minecraft assets folder. The source index is `indexes/36.json` under `minecraft/sounds/`. The mono 48 kHz Opus file contains seven two-second slots, in order, for `random/bow`, `random/bowhit1`, `random/anvil_break`, `random/orb`, `entity/player/hurt/fire_hurt1`, `liquid/lavapop` and `random/anvil_land`. The [phone mixer](../../src/arcade/temple/media.ts) layers the land and break sounds on impact.
- The [level-up chime](../../assets/audio/temple/levelup.webm) uses `minecraft/sounds/random/levelup.ogg` in the same supplied index. FFmpeg converted the complete effect to mono 48 kHz Opus in WebM. It takes the place of the orb sound for the pickup that completes each level.
- The [block renderer](../../src/arcade/temple/blocks.ts) uses [GLB meshes](../../assets/models/temple) exported from the original 26.2 block definitions with [Blender](../../scripts/temple/export.py). Each element uses its supplied coordinates, face textures, UVs and rotations. The [falling anvil](../../src/arcade/temple/anvil.ts) uses the anvil model (`anvil.json`) and parent template (`template_anvil.json`). The top and body use separate iron textures. Fragments sample the body texture. The warning uses the supplied [shadow](../../assets/sprites/temple/26.2/textures/misc/shadow.webp) projected onto the deck.
- Oak fence posts (`oak_fence_post.json`) and rails (`oak_fence_side.json`) reference [oak planks](../../assets/sprites/temple/26.2/textures/block/oak_planks.webp). They inherit the post (`fence_post.json`) and side (`fence_side.json`) geometry. Each connected post supplies half of both rails.

## Rebuild the block models

Restore the original 26.2 block definitions in the [external Blender directory](../art.md#editing-the-genie-in-blender). From the repository root, run the following command to export the anvil, single post and connected fence.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/temple/export.py
```
