# Big Orange Heads · Collage style and sources

The paper cast, lettering and scenery use fragments of public-domain scans and photographs. On the shared screen, the Cloud Palace Genie presides over the lobby. On Make a Wish, the active Genie wears the selected mask and holds both matching palms open above the lamp. The Steeplechase Face identifies human players until they receive a Big Orange Head. At Ready, each phone shows the game’s animated cutout against the starry sky. The Bumper Balls cutout shows two Steeplechase marbles on the Genie’s hand. The phone and TV share the same 3D Genie and paper cutouts. The lobby controls stay still while the sky moves. The Forum scoreboard hangs beside the player tickets between games.

The shared screen uses the supplied [highlight-1](../assets/audio/highlight-1.webm) for the pause sound.

## Handwritten icons

The six icons in the supplied `IMG_5840.jpg` were isolated with ImageGen and traced with smooth quadratic curves in both Orange Hand weights. The [icon component](../src/HandIcon.tsx) uses private-use glyphs U+E000 through U+E007. The wider house and heavier arrow mark Lobby and Restart in the header. The narrow house marks Lobby on the win screen. The thinner arrow appears on Spin and the phone rotation hint. The outline gem marks the active and incoming Genie. The gamepad marks the demo. The backpack and sideways phone from the supplied `IMG_5841.jpg` use the same tracing process for the Wish Book button and rotation hint.

## Button sounds

Ordinary button presses cycle through the supplied `new-audio-2` recordings [tarot-1](../assets/audio/tarot-1.webm), [tarot-2](../assets/audio/tarot-2.webm) and [tarot-3](../assets/audio/tarot-3.webm) in order.

The supplied `new-audio` recordings provide the [selection sounds](../src/selectionSounds.ts). The mask recordings follow picker order from 1 through 8 (Tiki, Drama, Japanese Oni, Stephane, Plague Doctor, Cat, Majora’s Mask and Batman). The selection files are stereo 48 kHz Opus in WebM with quiet tails trimmed for phone downloads.

- Ready uses the supplied `ready-select-1.wav` at −5, −2.5, 0, +2.5 and +5 semitones. The [middle variant](../assets/audio/ready-select-3.webm) keeps the original pitch.
- Selecting or deselecting a wish uses the [original button click](../assets/audio/wish-click.webm) lowered one octave at 55% amplitude. Lock-in plays one chime for the highest rarity selected.
- Common and forced orange head wishes use five renders of the supplied `wish-select-1.wav`, from [warm](../assets/audio/wish-select-1.webm) to [bright](../assets/audio/wish-select-5.webm). The [rare chime](../assets/audio/wish-select-rare.webm) adds a lower octave, a high echo and short reverb. The [legendary chime](../assets/audio/wish-select-legendary.webm) layers two lower octaves, twinkles cut from the first bell and a wide reverb tail. All effects are baked into the files.

## Results sounds

The TV uses the supplied BOH_Audio recordings [high 1](../assets/audio/multihit-high-1.webm) and [high 2](../assets/audio/multihit-high-2.webm) for IQ gains, and [low 1](../assets/audio/multihit-low-1.webm) and [low 2](../assets/audio/multihit-low-2.webm) for IQ losses. The original files use the spelling `multhit`. The game uses Opus in WebM for all recorded sound effects.

## Genie heart loss

The editable heart (`heart.blend`) keeps both textured meshes from `source/HeartExportFriendly.blend` in the supplied `lowpoly-human-heart.zip`. Reference planes and the original lighting rig were removed. No license information accompanied the archive. Check distribution rights before publishing.

The [heart-loss sound](../assets/audio/art/heart-loss.webm) combines two effects generated with OpenAI Sound. The heartbeat is trimmed, pitched up and repeated with a stronger second pulse. The burst layers a wet pop over a quieter, lower-pitched copy of the [race explosion](../assets/audio/race/explosion.webm). The supplied recording’s distribution rights also apply to this mix.

Run `blender -b "$BOH_BLENDER/heart.blend" -P scripts/print-heart.py` with Blender 4.5 and FFmpeg to render the [heart](../assets/sprites/art/genie-heart.webp) and [burst](../assets/sprites/art/heart-burst.webp). The [printer](../scripts/print-heart.py) groups adjacent faces into spinning fragments and packs 16 frames at 20 fps into a four-by-four sheet.

Run `blender -b "$BOH_BLENDER/genie.blend" -P scripts/pose-heart-loss.py` to refresh the [reaction poses](../assets/models/genie/pieces/reactions.glb). The [pose script](../scripts/pose-heart-loss.py) shapes the smile and scowl in memory. Drama uses its existing comedy and tragedy poses. The two masks without mouth openings use fitted lips. The gallery’s resting expressions stay unchanged.

The flinch uses the Rounded pose from the Genie hand rig (`genie-hands/Genie.blend`). Rebuild the hand poses with `blender -b "$BOH_BLENDER/genie-hands/Genie.blend" -P scripts/genie-hands/export.py`.

## Async Chess

The [board](../assets/sprites/art/chess/) and [fonts](../assets/fonts/) come from the supplied [Chess.com play page](https://www.chess.com/play/online) export, `www_chess_com`. The fonts and SVGs retain their original contents. The board texture uses lossless WebP. File names omit download timestamps. The square backgrounds use the two main colors of `200.webp` directly in CSS.

The [clock face](../assets/sprites/arcade/chessClock.svg) uses the saved HTML’s inline SVG. The [styles](../src/arcade/chess.css) adapt the supplied board layout, player, clock and vertical move list styles. The Chess V3 font supplies the clock digits, piece symbols, crown and flag. The [clipping register](../spec/clippings.json) lists the supplied files. These assets are for the local adaptation. Confirm redistribution rights before publishing.

The editable set (`chess/chess-pieces.blend`) comes from `source/chess set.glb` in the supplied `chess-set.zip`. The archive included no creator or license information. The scene isolates one of each piece per side, joins the black king, repairs overlapping geometry, normalizes the heights and adds polished ivory and dark finishes. The mobile set uses 19,400 triangles across twelve pieces.

Run `blender -b "$BOH_BLENDER/chess/chess-pieces.blend" --python-exit-code 1 -P scripts/chess/export.py` with Blender 4.5. The [exporter](../scripts/chess/export.py) bakes the finishes into vertex colors in [chess_models.glb](../assets/models/chess/chess_models.glb). Then run `blender -b --factory-startup --python-exit-code 1 -P scripts/chess/print.py`. The [printer](../scripts/chess/print.py) renders 48 angles in one orthographic strip with shadows and prints the first frame separately for ordinary Black pieces. Each angle uses the center 64 × 80 pixels of an 80 × 80 square. The [game](../src/arcade/chessModels.ts) loads the required WebPs on demand. White and Identity Theft copies turn once every 4.8 seconds. Ordinary Black pieces and reduced motion use the first angle. Shogi uses the bishop for 金 and the knight for 銀. The Chess V3 symbols provide a fallback while a piece loads or if its image fails.

The [earlier board photograph](../assets/sprites/chess/white-pieces.webp) and [cutout printer](../scripts/print-chess.mjs) are archived with the previous set. Distribution rights for the photograph are unverified.

The [chess sound effects](../assets/audio/chess) use eleven MP3s from the supplied Chess.com puzzle page export. The saved online board theme references its sound set by remote URL. Only the puzzle effects were present locally. The [host sound bank](../src/arcade/chessAudio.ts) plays the landing portions of the two hop clips for moves, the impact from the explosion for captures, and puzzle feedback for checks, promotions, invalid moves and results. The ten-second warning uses the supplied clock effect. The [clipping register](../spec/clippings.json) records the original filenames. Playback uses local files only.

The phone’s move timer adapts the `cc-progress-bar` markup, dark theme colors and numeric label styles from the supplied Chess Puzzles HTML and CSS export.

## Countdown sounds

The host countdown plays the supplied BOH_Audio recordings [foil-5](../assets/audio/instruments/foil-5.webm) through [foil-1](../assets/audio/instruments/foil-1.webm) as the Genie shows each finger count.

## Music and victory cues

The music files in `assets/audio/music` use stereo Opus in WebM at 48 kHz.

The [success effect](../assets/audio/music/success.webm) and [invincibility music](../assets/audio/music/invincibility.webm) come from the supplied `success.m4a` and `invicbility.m4a` respectively.

The TV plays [Sacred Springs](../assets/audio/music/sacred-springs.webm) by Akira Ifukube during wish selection and [Metallic Madness (Bad Future, JP, Look-A-Like Mix)](../assets/audio/music/metallic-madness.webm) during Penguin’s Arena. Both tracks come from the supplied M4A files.

## Lobby and Playing the Ponies music

[Baiana](../assets/audio/music/baiana.webm) by Barbatuques comes from the supplied M4A. The TV lowers the volume and filters out high frequencies in the lobby, then brings the same recording up to full volume for horse selection.

[The lobby track](../assets/audio/music/lobby.webm) is one 30:57 loop from the supplied *Bejeweled 2 Music – Main Game Track* video with the level reduced by 8 dB. The game uses only the audio. Review distribution rights before publishing the track.

## Killer Geen Black

The [game assets](../assets/sprites/geen) come from the supplied Mac copy of _Killer Queen Black_ 1.70.10 (Liquid Bit, LLC). They are for this local adaptation. Check distribution rights before publishing them. The active Genie’s selected mask sits on the Queen’s face on the title card and throughout play on the TV and phones. The Workers keep their original sprites.

The [extractor](../scripts/extract-geen.py) uses FFmpeg with libopus for the effects and reads three bundles in `Contents/Resources/Data/StreamingAssets`. The [clipping register](../spec/clippings.json) identifies named sprites, animation ranges and texture crops before transparent padding is removed.

- **Players.** `assets_playersprites` supplies five blue Worker outfits with idle, running and jumping poses, each with and without a berry. The [five blue Warrior wing frames](../assets/sprites/geen/wings.webp) sit behind winged Workers, including berry carriers. The extractor keeps the original sprite pivots at (26, 22) in 48 × 24 cells. The gold Queen uses standing, running, flying, wing and dash poses. The [renderer](../src/arcade/geen/render.ts) mirrors the original frames, turns the Queen along the dash direction and positions the existing Genie mask over her head. The Ready panel uses a running carrier and a flying Queen. The TV and phone share the same animation frames.
- **Stage.** `assets_gameplay` supplies six backgrounds and three platform cuts per tileset. [The maps](../src/arcade/geen/maps.ts) use Snail Temple, Fortress, City, Tally Field, Beetle and Throne Room in ascending seat order. A blue nest cut holds one socket per required berry. The morning star selection frames mark bombs and a mirrored gold laser flash marks their blast. The blue shield breaks on a knockout and brackets a protected Worker. A deposit immediately replaces the empty hole with a centred berry on both screens. Reduced motion holds poses still and skips the shatter.
- **Phone.** The local character has a single triangle overhead. The extractor rotates `Arrow_Blue` and `Arrow_Gold` from `assets_gameplay` 90° clockwise. Translucent controls sit over a fixed view of the arena. The same background texture fills the margins.

The [host sound bank](../src/arcade/geen/audio.ts) uses 16 original effects from `assets_sharedui`. The extractor follows the `snd_*` event references and saves the [clip weights, pitch and gain ranges](../src/arcade/geen/effects.json). The host mixes these at 55% gain and groups nearly simultaneous repeats. The extraction excludes music.

| Action                             | Sound event                                         | Original clip                                           |
| ---------------------------------- | --------------------------------------------------- | ------------------------------------------------------- |
| Jump and land                      | `jump`, `workerLanding`                             | `jumpy`, `workerLand1`                                  |
| Pick up, throw and deposit         | `pickUpBerry`, `throwBerry`, `depositBerry`         | `alienphonecall_short`, `flap_2`, `cadey-pupsound`      |
| Queen takeoff and dash             | `wingFlap`, `dash`                                  | `flap_3`, `snd_dash_new_1`                              |
| Berry impact and kick              | `berryGlance`                                       | `berryhit1`                                             |
| Body contact                       | `glance`                                            | `steam_hit` and variants 2–4                            |
| Knockout and return                | `death`, `respawnBlue`                              | `sfx_regular_death_sting`, `snd_rise_up_feedback_3blue` |
| Hard scenery bounce and bomb blast | Adapted from `warriorBump` and `laserShotExplosion` | `sfx_bounce_a`, `sfx_digital_fuzz`                      |

To rebuild from the project root, install the project dependencies for Prettier, activate a Python virtual environment and pass the path to the supplied `Contents` directory.

```sh
python3 -m pip install UnityPy==1.26.3 Pillow==13.0.0
python3 scripts/extract-geen.py "$HOME/Desktop/Contents"
```

## Omega Genie

The active mask and its matching hands sit in front of a deep-sky print. Two coils of shell ribs connect the eyes to the gloves. During the split the eye sockets close, the jaws separate and the heart appears. Runners wear their current portraits. Show the boss’s health and energy across the top and each runner’s health along the bottom. Name tags, health and reload progress follow the runners. The striking hand lifts, holds over its side and hits the floor as the shockwave starts. The eyes and heart show which target is vulnerable. Keep slam markers and damage multipliers off the stage. The [clipping register](../spec/clippings.json) records the crops in [art/omega](../assets/sprites/art/omega).

The six new source images are public domain. The renderer uses the artwork in separate layers. It does not include frames from the supplied motion reference.

- [Helix Nebula in Infrared](https://commons.wikimedia.org/wiki/File:Helix_Nebula_in_Infrared.jpg) by NASA/JPL-Caltech/J. Hora (Harvard-Smithsonian CfA). The color-shifted central crop supplies both the distant sky and reflected light along the beam.
- [The Sun at 304 Å](https://commons.wikimedia.org/wiki/File:AIA_photos_of_the_Sun_at_304_%C3%85.jpg) by NASA/SDO. A disk with the black sky keyed out supplies the muzzle, fire and impact. A horizontal slice of the solar surface runs along the laser.
- Four plates from Ernst Haeckel’s *Kunstformen der Natur* supply the moving parts. [Discomedusae](https://commons.wikimedia.org/wiki/File:Haeckel_Discomedusae_8.jpg) supplies the blue jellyfish and trailing filaments, with white paper keyed out. Scan by Ragesoss, cleaned by Ilmari Karonen. The red rosette comes from [Actiniae](https://commons.wikimedia.org/wiki/File:Haeckel_Actiniae.jpg). [Acanthophracta](https://commons.wikimedia.org/wiki/File:Haeckel_Acanthophracta.jpg) supplies the starburst and smaller sparks. The jaws, articulated ribs, eye rims, coils and dart are separate cuts from [Ammonitida](https://commons.wikimedia.org/wiki/File:Haeckel_Ammonitida.jpg). The two monochrome plates have their dark backgrounds keyed out.

- [Heart Model](https://commons.wikimedia.org/wiki/File:Heart_Model.png) by BruceBlaus, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The renderer clips away the white background and scales the heart to pulse. The adapted heart remains under the same license.
- [AK-47 type II](https://commons.wikimedia.org/wiki/File:AK-47_type_II.png) by Cpl. D.A. Haynes, public domain, US federal work. The game rotates and scales the transparent cutout.

## Player stats

Player cards display IQ as text. The supplied [Adobe Stock brain preview](https://stock.adobe.com/images/141669980) (141669980) is archived at [brain.webp](../assets/sprites/art/stats/brain.webp). No license information accompanied the upload.

The [black stat icons](../assets/sprites/art/stats/) use rounded outlines. [Lucide](https://lucide.dev/icons/) supplies the brain, flexed biceps, heart, handshake and clover from `lucide-react` 1.96.0 with a 2.25-unit stroke. Love pairs the same heart in two sizes, with a 2-unit stroke on the smaller heart. [Phosphor](https://github.com/phosphor-icons/core) supplies the stacked coins and praying hands from its bold set in `@phosphor-icons/core` 2.1.1.

## Playing the Ponies

The [track and phone artwork](../assets/sprites/race) comes from the horse racing prototype and the user-supplied Japanese *Winning Post 2* cartridge image. The [track renderer](../src/arcade/raceScenery.ts) reads four 256 × 224 cells from one [lossless WebP sheet](../assets/sprites/race/course-frames.webp). In reading order, the cells reproduce frames 640, 1025, 1500 and 6940. The [clipping register](../spec/clippings.json) records crops relative to those frames.

The original tile sheet and all 1,321 tile maps are available in Git at `58db858`. Each map contains 32 × 28 little-endian 16-bit tile indices after gzip decompression. Each index selects an 8 × 8 tile from a sheet 128 tiles wide. The maps start at frame 550 and advance five video frames at a time.

The game wraps the hedge, rail and turf tiles from frame 1025 around a single oval. The home straight has one gate from frame 640. Its two contrasting tiles mark the finish below the post from frame 6940. The distance strip from frame 1500 stays at the top throughout the lap. The [lane geometry](../src/arcade/raceTrack.ts) places the horses and one hurdle on each of the four bends.

The [silk palette](../src/arcade/raceSilks.ts) uses row 5 for yellow #1, row 3 for red #3 and row 4 for blue #4. It tints the light and dark clothing on each jockey to match the number disc across the five views in `field.webp`, their reflections and the phone strip. The Ready icon on human phones plays the red-silk jockey’s four side-on poses from row three of [the runner sheet](../assets/sprites/race/runners.webp). [DotGothic16](../assets/fonts/DotGothic16-Regular.ttf) supplies the lettering. The posts and rails use the top 11 pixels of the [wood frame](../assets/sprites/race/wood.webp). Each jumping horse leaves its turf shadow on the ground. After a missed jump the horse and rider blink three times in one second over a steady shadow. Reduced motion dims the sprite throughout the slowdown. Epona and horses using Nitro break apart their own sections of the rails. The [wooden snap](../assets/audio/race/hurdle-break.webm) was generated with OpenAI Sound, trimmed to the impact and mixed down to mono at 32 kHz.

The [bonk](../assets/audio/race/bonk.webm) on a missed jump comes from OpenAI Sound, trimmed and pitched down. The [explosion](../assets/audio/race/explosion.webm) comes from the supplied Roblox Explosion Sound Effect WebM (Y2A43FW0fb4), trimmed to 0.430–1.546 seconds and mixed to mono. It plays with the wood snap. Check distribution rights before publishing the supplied recording.

The race’s [blue nitro trail](../assets/sprites/race/nitro.webp), [curled peel](../assets/sprites/race/banana.webp) and [shockwave](../assets/sprites/race/shock.webp) come from the editable Blender scene (`race/pony-wishes.blend`). Print all three with `blender -b "$BOH_BLENDER/race/pony-wishes.blend" --python-exit-code 1 -P scripts/print-pony-wishes.py`. The trail’s eight frames run at 16 fps. Use the first pose and a stationary shock ring with reduced motion.

The [blast strip](../assets/sprites/race/hurdle-blast.webp) has 18 transparent 144 × 144 frames at 24 fps. To print the editable fireball, smoke and embers (`race/hurdle-blast.blend`) in Blender 4.5, run `blender -b "$BOH_BLENDER/race/hurdle-blast.blend" --python-exit-code 1 -P scripts/print-hurdle-blast.py`. The [script](../scripts/print-hurdle-blast.py) can rebuild the scene from scratch using `--factory-startup` in place of the scene path.

Epona’s 24 gallop poses come from the supplied `model.glb` and its `gHorseIngoGallopingAnim` action. The original Three.js renders use flat shading and nearest-neighbor sampling. The [Ready and phone strip](../assets/sprites/race/genie.webp) and [TV race sheet](../assets/sprites/race/turns.webp) use 192 × 144 cells. The TV sheet uses five views and their reflections to cover eight headings. The [race broadcast](../src/arcade/raceBroadcast.ts) places the active Genie’s `genieHorse.webp` cutout at the saddle in each view and pose. The paddock and Genie’s phone use the same mask and follow the side view’s gallop. Epona runs at 1.5 times the regular sprite width, with a shadow that snaps to each new heading on the same frame as the horse. The stall doors mask the horses as they emerge. Reduced motion holds the camera on the straight, uses still poses and skips flying debris.

The [result board](../assets/sprites/race/results.webp) combines the race board, lamps and digits from the prototype window sheet. The TV preserves the board’s 256 × 224 proportions. The four lower lamp panels show the winning side and bib. The board highlights the first picked finisher in gold and lists the standings, pick counts, distances and split times. The private screen uses the notebook and paddock for the winning side.

These game assets are for the local adaptation. Distribution rights for the supplied material are unverified. The web build excludes the original cartridge, GLB and Blender scene.

## Bumper Balls 64

The showdown arena uses graphics from the user-supplied *Mario Party (USA)* N64 cartridge image (Nintendo and Hudson Soft). This is an exception to the collage sources below. The assets are for this local adaptation. They are not public-domain art. Review rights before distributing a build with these assets. The game does not load or distribute the cartridge image.

- [Island and cast](../assets/models/showdown/bumper.glb) contains converted, textured meshes. MainFS directory 49 supplies the island (0), ball (1), five alternate ball patterns (2) and six Blooper poses (3–8). Directory 56 supplies the two water materials (2 and 3). The grass is leveled to the collision plane. The sea tiles extend to fill wide screens.
- Directories 1–6 supply the riders (158) and the idle, walk, run, fall and floating motions (0, 1, 3, 23 and 17). Toad from directory 7 (model 0, motions 1, 9 and 8) rides a second red ball when seven humans play. Assign riders in seat order, skipping the outgoing Genie. In an eight-player opener, the eighth seat reuses the first rider on a different ball. The [countdown digits](../assets/sprites/showdown/countdown.webp) come from directory 0, file 124.
- The [water surface](../src/showdown/water.ts) uses the cartridge’s 400-unit grid, 40-unit amplitude, quarter-cycle offsets and diagonal texture scroll, extended for wide screens. The blue mask stays fixed on the wave mesh while the translucent color layer scrolls over it, revealing the submerged edge of the island. The [splash](../assets/sprites/showdown/splash.webp) and [wake](../assets/sprites/showdown/wake.webp) are the original 16-frame sequences from directory 0, files 36 and 37. The [rider](../src/showdown/rider.ts) blends the motion clips according to ball speed. Toad uses his own step cycle at both speeds and his idle pose afloat. The grass edge marks the shrinking arena. The original fall, splash and Blooper pickup continue under the result banner after the last elimination, with the island and scores frozen. Reduced motion hides riders on elimination.
- The [reference frame](https://mario.wiki.gallery/images/4/40/Bumper_Balls1.png) informed camera pitch, lighting and composition. The phone camera looks down more steeply for aiming. Player names, contact shadows, metal ball throws and impact rings are rendered locally. The clock shows seconds until the platform closes.
- Format references include PartyPlanner64’s [compression notes](https://github.com/PartyPlanner64/PartyPlanner64/wiki/Compression) and [model and motion formats](https://github.com/PartyPlanner64/PartyPlanner64/tree/master/packages/lib/models).

## Temple Run

The [running music](../assets/audio/temple-run/running.webm) comes from the supplied `atmaweaponFF6 - Temple Run (iOS) Music- Running Music.webm`. The host loops the audio from 0.1 to 61.1 seconds, encoded as stereo Opus at 48 kHz.

The cat, movement sounds and two cutaways come from the supplied vertical cat video. The live race uses the supplied Minecraft 26.2 anvil and oak fence models, block and item textures, projectiles, XP orbs and HUD. The supplied Minecraft assets folder provides the bow, impact, anvil, lava and XP effects. See the [source notes](temple/README.md), [cat frame list](temple/cat.md) and [scenery notes](temple/world.md). Check rights to the supplied material before redistributing it.

## Penguin’s Arena

The Ready sticker uses [Little Blue Penguin / Kororā](https://sketchfab.com/3d-models/little-blue-penguin-korora-8a58020139cf43bc821bfdfa01e13208) by Auckland Museum, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We simplified and rigged the supplied scan, animated it with stepped poses and rendered the [Ready cutout](../assets/sprites/penguins/korora.webp) from its victory dance. See the [conversion notes](penguins/korora/README.md).

The supplied Penguins Arena installation provides the remaining assets. Its rights are separate from the museum scan and public-domain collage. Check permission before distributing them. [penguin.glb](../assets/models/penguins/penguin.glb) packages the original Torque player mesh, skin weights, idle, run, fire, hit, fall and dance clips, the snowball and four glaciers. The [forehead jewel](../assets/models/penguins/jewel.glb) uses the Genie mask’s faceted stone and gold setting. It follows the kororā’s head through every pose. Human skins and expressions come from `data/shapes/player2` through `player4`. The HUD portraits and crosshair come from `client/ui`. The host uses the supplied `fire_bdn`, `impact_bdn` and `GuiPenguinDeath` effects. The [terrain map](../assets/sprites/penguins/terrain.webp) stores a 12 × 10 crop of the material weights and heights from `data/missions_terrains/08_flow.ter`. See [the asset notes](penguins/README.md) for the crop coordinates, glacier shelf and spawn points, and [power-up sources](penguins/README.md#power-ups) for the original models, textures, icons and sounds.

## Collage and animation principles

Aim for a vintage paper collage that feels playful and a little uncanny. The animated Genie pairs a low-poly mask, hands, lamp and smoke with cut-paper butterflies.

### Artwork and construction

Use the same rules in studies, placeholders and shipped screens.

- **3D models.** Use the [Blender CLI](#editing-the-genie-in-blender) for all model creation and updates. [Adapt a publicly available mesh first](../studies/ui-design.html#models). Check the license for modification and redistribution. Keep the source, creator, terms, attribution and changes here. Model from scratch only when a suitable mesh is unavailable.
- **Illustration.** Use the [3D models](../studies/ui-design.html#genie) for the Genie, hands and lamp. Build the other characters, scenery, decorative marks and cut lettering from public-domain fragments. Keep the original scans and colors. Record the creator, source URL, rights basis and cuts. If no suitable fragment exists, recompose or use readable type. Avoid generated illustrations, synthetic imitations of paper, arbitrary tints and complete pictures used as backdrops.
- **Construction.** Draw the shapes needed to hold, join, mask or operate the pieces. Authored vector paths can form a cabinet, rim, rope or indicator. Code can arrange sourced fragments, repeat a motif, clip a sheet and drive a mechanical display. Keep one accessible reading of repeated information.
- **Finish.** Shade contact surfaces, dim a receding plane or use grayscale on a deliberately monochrome material. Keep the treatment local and reversible. Record the affected piece, purpose and method. Keep the original color outside that material. When sampling a printed color, record the source pixel and value as for the Genie's grin.

### Reference notes

For recognizable objects, collect a period view in use and a different angle or construction detail. Record the source or supplied description, what the evidence shows, what the design borrows and what it leaves out. Check the source separately before incorporating any pixels.

**Forum scoreboard.** The supplied black-and-white arena photograph shows the suspension, flared silhouette, shared corner and recessed lower sign. The supplied front elevation distinguishes permanent team plates from lit fields. The layout sketch places the board left of the tickets. These are visual references only. The two views need not depict the same installation or date.

The [cabinet and lettering](../src/Jumbotron.tsx) use authored SVG. The [rope](../assets/sprites/forum-rope.svg) is a repeating drawing. [DotType](../src/DotType.tsx) uses the lamp size and spacing of the Humans counter throughout. Messages and hearts use five rows of lamps. Jumbotron scores and Results IQ digits use seven. The Results bar graph has 20 columns of five lamps. The [side face](../src/jumbotron.css) uses 68% brightness to turn the corner away from the light. The [ticket group](../src/scoreboard.css) uses a grayscale filter to keep it visually quieter than the Genie. The sky retains its color. One rope replaces the cable assembly, the round occupies the centre and the game name replaces advertising. No photograph, sponsor artwork or team logo is reproduced.

### Cutting and composing

- **Follow the silhouette.** Cut around the brow, the corners of the eye and the lower lid. Leave a narrow, uneven rim of paper. Use a few angled cuts, as in the Genie's smile. Trim away any leftover corners of the rectangular crop.
- **Keep the print visible.** Preserve the grain, halftone dots, worn edges and original colors. Try a small turn or a mirrored clipping to change the gaze. Let differences in scale, tilt and printing technique give the face its expression.
- **Borrow color from the clipping.** For the shadow inside the open mouth, sample a dark mark in the original grin. Its warm brown belongs to the same print as the teeth. Pure black would stand out.
- **Keep details sparse.** Give each scene one thing to watch. In the open-mouth pose, a dropped lip and a sliver of shadow tell the whole story. Leave the tongue out to keep the grin clear at small sizes.

### Moving the paper

- **Give each moving feature its own layer.** Keep the paper around each eye steady as the lid drops. Anchor the smile at its corners and move the lower lip. Squashing a whole clipping makes its border and grain move with the expression.
- **Use distinct poses for expressions.** Switch between a few readable frames with a hard cut. A half-closed lid on the way down and back up gives the blink its stop-motion feel. The whole character can still bob gently.
- **Vary the timing.** Offset paired movements slightly so they feel alive. Keep the pause between blinks long enough for the viewer to take in the face.

### The Cloud Palace Genie

Each phone previews Stephane until the player chooses a mask, then previews that choice. The shared lobby Genie always wears Stephane, even when players wave. During play, show the [current Genie’s mask](../src/genie/selection.ts) on the shared screen and every phone, including while players wait and when wishes are granted.

At handoff, restore the outgoing player’s human art. The winner’s current portrait moves into position, holds still for one second and turns edge-on. The chosen mask turns into view as the lamp and smoke appear. With reduced motion, show the mask immediately.

The default is [Stephane](../src/genie/mask.ts), an open-backed 3D mask. The supplied image guided the silhouette, facial planes, glowing eyes and forehead jewel. The mesh is original and uses no pixels from the reference. The [renderer](../src/genie/render.ts) projects the facets onto a transparent canvas, with a moving reflection and light from the lamp.

The [hands](#genie-hands) use the mask’s lacquer, with gold trim and a cut stone on each cuff. The [lamp](../assets/models/genie/pieces/lamp.glb) adapts a public model. The [animated artwork](../src/GenieArt.tsx) shares the lighting and materials across the set. [Smoke](../src/genie/smoke.ts) rises from the lamp opening behind the mask. The smoke and its glow match the mask’s hand color, including both Stephane finishes. In the lobby and on Make a Wish, [two more trails](../src/genie/GenieTrails.tsx) connect the mask to the cuffs. They follow the lobby palm down the player list and curve out to both open hands on the wish screen. Reduced motion holds the smoke still and updates its shape when the layout or player count changes.

Open the homepage for the pale violet **Opal** version. Append `?genie=amber` to preview **Amber** with a turquoise stone, deeper nod, wider grin and double blink. This setting stays in the current URL. On the host homepage, both finishes follow the mouse across the window. The face turns and nods toward the cursor, then centers when the mouse leaves or the window loses focus. It blinks in place between movements. The phone and in-game faces keep their eight-second turn. Use the [shared timing helpers](../src/genie/timing.ts) for all Genie motion on the host and phones. Animate at 20 frames per second, including mouse tracking, hands, smoke and trails. Keep gameplay timing independent. In the lobby, the brass lamp floats gently with the smoke attached to its spout. Reduced motion holds the selected expression still. The [spring](../src/genie/spring.ts) drives both the canvas and CSS timing.

### Editing the Genie in Blender

Keep editable Blender projects outside the checkout. Set `BOH_BLENDER` to their directory before using the commands in this guide. To recover the originals from Git history, run the following once from the repository root into an empty directory.

```sh
export BOH_BLENDER="$HOME/Documents/Big Orange Heads/Blender"
mkdir -p "$BOH_BLENDER"
git archive 44aeef7:assets -- '*.blend' temple/26.2/models/block | tar -x -C "$BOH_BLENDER"
```

Use the Blender CLI for model creation and updates throughout the project. The editable Genie scene (`genie.blend`) contains the masks, lamp and crystals. The hand rig (`genie-hands/Genie.blend`) supplies all game gestures. Use a background Python script to edit the scene and save the source. Run these commands from the repository root after saving changes. The export was tested with Blender 4.5.3 LTS. On macOS, substitute `/Applications/Blender.app/Contents/MacOS/Blender` for `blender` if needed.

```sh
blender --background --factory-startup "$BOH_BLENDER/genie.blend" --python-exit-code 1 --python scripts/export-genie.py
blender -b -Y "$BOH_BLENDER/genie-hands/Genie.blend" --python-exit-code 1 -P scripts/genie-hands/export.py
npm test -- src/genie src/arcade/penguins
node scripts/print-genie.mjs
```

The [GLB writer](../scripts/genie_glb.py) stores position and morph data in binary accessors. Panel boundaries and surface names let the [Vite importer](../scripts/genie-geometry.mjs) restore the original faces for the canvas renderer. Alternate masks load on demand.

The [exporter](../scripts/export-genie.py) reads the local mesh of each named object. Apply modifiers, rotation and scale in Blender. Object locations only arrange the gallery. Keep each object's `origin` property for placement on the canvas. One Blender unit spans 100 canvas units. The face points toward Blender’s negative Y axis. The exporter flips the winding for downward screen Y and stores the depth toward the viewer as Z.

Material names are either `#RRGGBB` colors or [renderer surface names](../src/genie/mask.ts). Preserve the relative shape keys `blink` and `smile` on Stephane and `sorrow` on Drama. The game blends their vertex offsets at runtime. Check the still pose, both turns, both Drama expressions and the [small portraits](#small-portraits-and-minigames). Keep the scene outside Git. Commit [on-demand masks](../assets/models/genie/models/), [shared pieces](../assets/models/genie/pieces/) and regenerated prints together. Playing and building the game require no Blender installation.

### Genie masks

Use **Stephane, Batman and Japanese Oni** as the style references. Check the silhouette from straight ahead and on both turns before adding fine features.

- **Follow the contours.** Build broad, roughly square quads in rows across the brow, cheeks and jaw. Turn the rows around eyes and curved openings. Give each panel one reflection and one fine outline. Preserve those edges in the canvas export so the renderer skips internal diagonals.
- **Use points deliberately.** Taper a row into a triangle at a horn, fang, ear or beak. Leave clear space around the eyes and mouth. Check that adjacent panels share edges and hold their shape in every expression.
- **Fit the jewel.** Keep Stephane’s original stone and bezel. On each alternate mask, parent a copy named `<mask>-gem` to the shell with its origin at the center of the stone’s front face. Tilt it with the forehead, scale uniformly and fit the back edge of the gold setting to the surface. The [exporter](../scripts/export-genie.py) bakes the mounts into [gems.glb](../assets/models/genie/pieces/gems.glb). Check that the glint follows the gem through turns and nods.
- **Carry the color through the pose.** Set the [hand palette](../src/genie/props.ts) from the main lacquer or a distinctive accent. Match both lobby hands, the pointer and the offering hand. Shade the cuff darker and preserve its gold trim and stone. Oni uses red.

| Mask | Four-sided shell panels | Hand color |
| --- | ---: | --- |
| Stephane | 124 including the setting | Violet or Amber |
| Batman | 86 | Slate |
| Japanese Oni | 54 | Vermilion |
| Tiki | 74 | Chestnut |
| Drama | 68 | Porcelain |
| Plague Doctor | 76 | Plum |
| Cat | 76 | Silver |
| Majora’s Mask | 72 | Violet |

The supplied `captainfalcon.glb` shows Polygon Captain Falcon. Its spherical and linear texture mapping meshes have 180 and 12 triangles respectively. Use their combined **192 triangles** as the target for each alternate shell, each hand, the glove and the lamp. Each alternate shell has a separate 58-triangle jewel and setting, giving 250 triangles when assembled. Preserve the original Stephane mask with its 162 panels (294 triangles), violet Opal finish, fine outlines and glowing eyes. The shadow panels turn under the upper lip. Keep a gap through the shell between the lips at rest and throughout the smile. Draw the same fine lines along every visible facet on all eight masks, including both Drama expressions. The canvas renderer applies pale lines in Opal and warm gold lines in Amber. The [model tests](../src/genie/genie.test.ts) allow a 5% difference. The reference’s 32 × 32 texture informed the stepped reflection, pale pink highlights and plum shadows. The game calculates its own colors from the turning facets and retains each mask’s identifying accents. No Captain Falcon mesh, pixels or animation clips ship with the game.

The alternate masks use the supplied references below.

- **Tiki** adapts the supplied `Aku Aku.fbx` from `aku-aku.zip`. The Blender model follows the four feather outlines and the tapered wooden face. Keep the raised orange brows above green-rimmed yellow eyes, the ochre nose, red lips and leaf beard. Fit the jewel below the feather roots. Match the hands and gloves to the chestnut wood. The archive includes no author or license file.
- **Drama** adapts Stephane’s open shell construction to the supplied theater mask image. Its [porcelain face](../src/genie/drama.ts) shares one mesh across comedy and tragedy. The brow, cheeks and mouth move with the round result. Keep both eyes and the mouth open through the mesh in both expressions.
- **Japanese Oni** adapts the supplied `onimask.obj` from `oni-mask.zip`. The 192-triangle shell follows the sculpt’s curved horns, brow, flared nose, cheekbones and sweeping tusks. Keep the eyes and mouth open. Use red lacquer, gold horns and ivory teeth. The archive contains no credit or license file.
- **Plague Doctor** adapts `mask_with_glasses_final.obj` from the supplied `plague-mask-sculpting.zip`. The hooked beak follows cross-sections of the sculpt, shortened in depth to fit the canvas on turns. A copper strip follows the stitched seam. Keep the raised goggles, brass rims, teal lenses and plum shell. Omit the rear straps and individual rivets. The archive contains no author credit or license file.
- **Cat** adapts `model.obj` in `source/2af3a660df67_model_obj.zip` from the supplied `cat-mask.zip`. The open shell follows the sculpt’s front surface with reduced depth for turns. Keep the pointed ear folds, open almond-shaped eyes, ivory nose and three dark whisker marks on each cheek. The texture guided the silver lacquer and markings. Match the hands, gloves and smoke to the silver face. The archive contains no author credit or license file.
- **Majora’s Mask** adapts the supplied `model.glb`. The 90-triangle file included a flat back. The rebuilt heart-shaped shell follows the original silhouette, with concentric octagonal eye rings and ten tapered spikes. The supplied model is separate from the CC0 collection.
- **Batman** adapts the supplied [The Dark Knight Rises Batman Cowl](https://www.thingiverse.com/thing:2479517) by Killonious ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). The mask follows the printed cowl’s surface with a new 192-triangle front shell, slate facets, white eyes and an open jaw.

### Genie hands

All gestures come from the same Blender rig (`genie-hands/Genie.blend`), adapted from Miodrag Sejic’s CC0 Godot XR Tools hand. See the [source, license and rebuild instructions](genie-hands/README.md) and the [Opal](../assets/sprites/genie-hands/Opal.webp) and [Amber](../assets/sprites/genie-hands/Amber.webp) pose sheets. Each view uses 91 quads and 10 triangles, including the gold-trimmed cuff and stones, for 192 triangles after triangulation.

The [hand exporter](../scripts/genie-hands/export.py) checks bone lengths, joint connections, intersections and panel counts. It stores [one topology](../assets/models/genie/pieces/hands.glb) for both the animated hands and the [printed game pieces](#small-portraits-and-minigames).

- Point with Sign 1 and offer the open Default pose in the lobby and choices. Mirror the open palm on Make a Wish. Check that the [smoke trails](../src/genie/GenieTrails.tsx) meet the cuffs.
- Use Sign 5 through Sign 1 for the countdown. Snap through Grip at the start of each wrist turn. With reduced motion, display the next sign immediately.
- Use Rounded for the recoil after losing a heart and Grip under the illustrated gloves for a Heart Attack slam.
- Use Hold for the hat brim, Pinch Large for the knight and Cup for the snowball. For the head reveal, change from Default pose to Grip 3 on the first frame of the zap.

<details>
<summary>Earlier hand studies in the original gallery</summary>

The original open-backed meshes in genie.blend adapt poses from Mint’s [Pointing Hand](https://mint.gg/free-3d-models/pointing-hand), [Open Palm Hand](https://mint.gg/free-3d-models/open-palm-hand) and [Boxing Glove](https://mint.gg/free-3d-models/boxing-glove). All three references are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No attribution is required. The front and side views guided the bends of the fingers and the volume of the padded glove. The [earlier engravings](#lobby-background-and-hands) guided the direction of each gesture.

The earlier countdown poses used Ningling’s photos of [one](https://commons.wikimedia.org/wiki/File:Chinesische.Zahl.Eins.jpg), [two](https://commons.wikimedia.org/wiki/File:Chinesische.Zahl.Zwei.jpg), [three](https://commons.wikimedia.org/wiki/File:Chinesische.Zahl.Drei.jpg), [four](https://commons.wikimedia.org/wiki/File:Chinesische.Zahl.Vier.jpg) and [five](https://commons.wikimedia.org/wiki/File:Chinesische.Zahl.Fuenf.jpg) ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)) as references for finger spacing and thumb placement. Luistxo’s [closed fist](https://commons.wikimedia.org/wiki/File:Bor-bortz-bost-5.jpg) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) guided the curve of the knuckles.

</details>

### Golden Genie Lamp

[Golden Genie Lamp by Mint](https://mint.gg/free-3d-models/golden-genie-lamp) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) · [source GLB](https://cdn.mint.gg/owned-artifacts/b77674068fc2aa22917738d3b0d9870624e7aa9830046ac29796fe20b532215b). No attribution required.

The lamp follows the left-facing silhouette of the Mint model. Its open-backed shell uses 93 four-sided panels and 6 triangles (192 triangles when triangulated). Run the panel rows around the domed lid, bowl and flared foot. Follow the bend of the spout and the curl of the handle with a raised ridge. Keep the dark opening in the flared lip under the smoke and the handle open through the full turn. Leave the brass bowl free of jewels and settings.

## Cloud Palace

The host uses [Cloud Palace, cut 1](../studies/backgrounds.html#clouds-1) in the lobby, between minigames and on the victory screen. The [shared scene](../src/sky/CloudPalace.tsx) leaves the entire display to the minigame during play. The star field, moon and two banks of clouds each have their own depth. The film grain stays fixed to the screen. In the lobby, the sky moves behind a stationary QR code. At Ready, the moon disappears and the foreground and sky follow the same tilt, with separate projections to keep the scenery behind the game. Choices and victory keep the camera still.

The [Forum scoreboard](../src/Jumbotron.tsx) uses flat SVG layers on two angled faces. Both use the same live score. The narrower nameplate sits behind the cabinet. The board hangs from a [single rope](../assets/sprites/forum-rope.svg) and sways gently unless reduced motion is enabled.

The four Cloud Palace prints in [src/sky](../src/sky/) come from the [paper sky study](../studies/backdrops.js). To reprint them after changing the study, run `node scripts/print-cloud-palace.mjs` with Playwright Chromium installed. The script uses the local clippings and keeps the extra paper around the edges for tilt. The regular build uses the checked-in prints.

Inspect the [Forum layers](../studies/host.html#forum) and [Cloud Palace planes](../studies/host.html#palace) in the [Ready composition](../studies/host.html). The study uses the game’s stylesheets with a fixed public scene. The [Forum sprite](../assets/sprites/host-forum.svg) preserves the two sets of five layers from [Jumbotron](../src/Jumbotron.tsx) at their original scale, with eight units of padding around the rim. The [perk icon](../assets/sprites/host-perk.svg) uses [Lucide Flame](https://lucide.dev/icons/flame) from `lucide-react` 1.96.0 with the study’s ivory stroke. Both exports keep the full artwork. [Refresh the study](development.md#ui-studies) when the scene changes.

### Lucide Flame license

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Orrery

The phone uses [Orrery, cut 4](../studies/backgrounds.html#orrery-4). Run `node scripts/print-cloud-palace.mjs --orrery` to print the meteor field, atlas and orbit rings at 1080 × 1920 with the same bleed. The [phone layout](../src/sky/orrery.css) places the original Jupiter and Saturn clippings separately so the rings stay circular when the phone turns. At Ready, a still star field and clouds frame the game cutout and ready button.

The sky and foreground share the phone’s tilt. Grain stays on the glass behind the artwork and controls. During play and private choices, the camera holds still and only the meteor field and faint orbits remain.

The [sky drift](../src/sky/drift.css) scrolls the host’s stars and the phone’s meteors left at 2 CSS pixels per second outside minigames. Each repeat takes half a second per pixel of the scaled print. A second copy covers the feathered edges. The phone pauses the drift during play and showdown. Reduced motion holds both prints still.

### Small portraits and minigames

Run `node scripts/print-genie.mjs` with Playwright Chromium installed to refresh the transparent renders in `assets/sprites/art/` and `assets/sprites/art/masks/`. The [printer](../scripts/print-genie.mjs) uses the game meshes at fixed poses. The normal build uses the checked-in prints.

- `genie.webp` shows the front of the mask on the roster and phone.
- On the TV and Genie phone, Playing the Ponies animates the [24 side views of Epona](../assets/sprites/race/genie.webp) at 20 fps. The masked rider follows the height of the saddle in each frame. The printer keeps the turned Genie mask in `genieHorse.webp`. The standalone human rider print uses the Steeplechase Face. Reduced motion and the standalone `horse.webp` use the tenth pose. The Genie waves a [1920s Stetson](https://commons.wikimedia.org/wiki/File:Stetson_cowboy_hat_1920s_renovated_6.JPG) from a public-domain photograph by -oo0(GoldTrader)0oo-. The printer clips the [640-pixel copy](../assets/sprites/portraits/stetson.webp), tilts the crown and places the tip of the curled brim between the Genie’s thumb and finger in `hat.webp`. The hand lifts the tilted brim ahead of its sideways sweep. The hand and hat rotate together from −24° to 32° around the jeweled cuff, slowing at the ends of the arc. Reduced motion holds the hat aloft.
- `chess.webp` uses the rig’s Pinch Large action. The [printer](../scripts/print-genie.mjs) mirrors the [supplied white knight](../assets/sprites/chess/knight.webp) to face left and places it behind the thumb and in front of the index finger. The Ready stickers lift and set down the piece.
- `humanGlove.webp` in Omega Genie uses the illustrated No. 100 glove from [Spalding’s Official Bowling Guide, 1910, scan page 121](https://tile.loc.gov/storage-services/public/gdcmassbookdig/spaldingsofficia01karp/spaldingsofficia01karp.pdf#page=121). The illustration is in the [U.S. public domain](https://commons.wikimedia.org/wiki/File:Spalding%27s_official_bowling_guide_(1910)_(IA_spaldingsofficia01karp).pdf). The [source crop](../assets/sprites/portraits/spalding-glove.webp) starts at (177, 2340) on a page rendered 3440 pixels tall. The printer clips the hanging glove, turns it upright and mirrors it to make a pair.
- The printer clips the handset out of the [supplied Nokia photo](../assets/sprites/portraits/nokia.webp) for `phone.webp`.
- In Penguins Arena the [toss animation](../src/arcade/penguins/SnowToss.tsx) places the [snowball](../assets/sprites/penguins/snow1.webp) between the palm and the two nearest fingers. Cup closes around the ball, Rounded catches it and the open hand turns at release. The Bumper Balls sticker presents the Steeplechase marbles on an open hand.
- Each mask has pointing and offering hand poses for instructions and personal choices.

## How to trace a cut

The [clipping register](../spec/clippings.json) maps the scanned components of each WebP in `assets/sprites/art/` to a list of zero-based indices into `clippings`. An empty list marks a pure 3D render. Each clipping records the scan filename, the bounding rectangle in percentages of that scan (left, top, width, height), and a CSS clipping path or `null` for a rectangular cut. Paths are relative to the crop except on the individually clipped `title-` scans, whose paths use the original scan. Coordinates are rounded to four decimal places. The finished WebP files preserve the assembled layouts, including repeated, mirrored and rotated fragments.

The scan names below identify sources. The game downloads no assets at runtime from these institutions. The public-domain statements describe the source register’s U.S. basis. Some credits link to the original scan as well as the holding institution.

## Winner and results papers

These U.S. theatrical lithographs from 1898 and 1899 are in the public domain in the United States. The Library of Congress lists no known publication restrictions for each print. The [clipping register](../spec/clippings.json) records four rectangular cuts from the original TIFFs. The game ships [local WebP textures](../assets/sprites/art/vaudeville/) at the cropped pixel sizes.

- [McIntyre and Heath’s Comedians, the epitome of vaudeville](https://www.loc.gov/item/2014635711/), U.S. Printing Co., Cincinnati, 1899. The [scan](https://tile.loc.gov/storage-services/master/pnp/var/0300/0362/0362u.tif) supplies the grained top margin for the paper stock and the ornamental scroll above the title for the winner’s frame.
- [M’lle Anna Held’s eyes](https://www.loc.gov/resource/var.0348/), Strobridge Lith. Co., Cincinnati and New York, 1898. The third pair of eyes in the [scan](https://tile.loc.gov/storage-services/master/pnp/var/0300/0348/0348u.tif) repeats over the red backing. The red overprint keeps the eyes behind the player tickets and the gold announcement.
- [Zan Zig performing in four magic vignettes](https://www.loc.gov/pictures/item/2014636961/), Strobridge Litho. Co., Cincinnati and New York, 1899. The [scan](https://tile.loc.gov/storage-services/master/pnp/var/1600/1679/1679u.tif) supplies the gold rings on the curtain above the magician. The trim runs along both edges of the callout ribbon and under the next phase label.

## Lobby background and hands

The original star chart crop remains in `hercules.webp`. The earlier hand engravings guided the poses of the 3D hands. The cuff jewels stay on the hands. The offline studies use a still frame of the smoke in `smoke.webp`.

- `stars.jpg` · [Star Cluster in Hercules, plate XIV, Étienne Léopold Trouvelot, 1882](https://commons.wikimedia.org/wiki/File:Trouvelot_-_Star_Cluster_in_Hercules.jpg). Public domain. [Scan](https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Trouvelot_-_Star_Cluster_in_Hercules.jpg/1280px-Trouvelot_-_Star_Cluster_in_Hercules.jpg)
- `index.svg` · [Index 435, John Polhemus Printing Co., 1895](https://commons.wikimedia.org/wiki/File:Polhemus_Index_435.svg). Public domain. [Printer’s pointing hand](https://upload.wikimedia.org/wikipedia/commons/4/42/Polhemus_Index_435.svg)
- `fig11.png` · [Sleight of Hand, Edwin Thomas Sachs, 1885, figure 11](https://www.gutenberg.org/files/50903/50903-h/50903-h.htm#fig11). Public domain in the United States. [Open palm on the left](https://www.gutenberg.org/files/50903/50903-h/images/fig11.png)

## [Brown chicken egg, Garitzko, February 2006](https://commons.wikimedia.org/wiki/File:Brown_chicken_egg.jpg)

Garitzko released the photograph into the public domain worldwide. The silhouette in `egg.webp` uses the original 585 × 806 pixel coordinates and shell colors.

- `Brown_chicken_egg.jpg` · [Photograph](https://upload.wikimedia.org/wikipedia/commons/8/81/Brown_chicken_egg.jpg)

## [Genie Lamps 1, Vicki Nunn](https://commons.wikimedia.org/wiki/File:Genie_Lamps_1.JPG)

The earlier collage used this lamp photograph. Vicki Nunn, the copyright holder, released the photograph into the public domain worldwide.

- `genie-lamp.jpg` · [Scan](https://upload.wikimedia.org/wikipedia/commons/4/43/Genie_Lamps_1.JPG)

## [Citrus sinensis, whole orange and wedge, U.S. Department of Health and Human Services](https://commons.wikimedia.org/wiki/File:Citrus_sinensis.jpg)

Public domain, U.S. government photograph and worldwide public domain release by Neutrality.

- `cut-orangeB.jpg`

## Human team emblem

[HashBrown](../src/HashBrown.tsx) clips the top smile from the [supplied 447 × 447 photograph](../assets/sprites/portraits/hash-browns.webp) with an SVG path in the original pixel coordinates. The view box starts at (110, 12) and spans 186 × 186 pixels. The smile marks the human victory banner, the round or set result tag and the Human label on phones. The smile is separate from the player portraits.

## Big Orange Head

The [supplied painting](../assets/sprites/portraits/big-orange-head.webp) is the source for both the [floating head](../assets/sprites/art/human-orange.webp) and [suit](../assets/sprites/art/human-suit.webp). The [clipping register](../spec/clippings.json) traces the sphere and jacket in the original 668 × 800 coordinates. Run `node scripts/print-humans.mjs` to rebuild both sprites. The active Genie’s hand appears in profile above the Steeplechase portrait and fires a [cuff trail](../src/genie/smoke.ts) from each fingertip. The [cast animation](../src/HeadReveal.tsx) holds the cuff still as the fingers curl. The 1.3-second zap starts at the five tip centers exported from the rig. Stars and flapping butterflies burst from each head as the smoke clears. Smoke covers the face before the orange head grows into place above the suit. The same head marks forced wishes and replaces that player’s portrait for the reign. Distribution rights for the supplied image are unverified.

The [smoke clip](../assets/sprites/art/head-smoke.webm) comes from an original Blender gas simulation (`head-smoke.blend`). Ten jets lift the white plume around a dense core. The [render script](../scripts/print-head-smoke.py) lights the gas from within as it opens around the head. A mirrored layer follows four frames behind. The 512 × 512 clip runs for 40 frames at 20 fps. The host keys out the black background. To rebuild the clip, make SciPy available to Blender 4.5’s Python and put FFmpeg with libvpx-vp9 on the path. Run `blender -b "$BOH_BLENDER/head-smoke.blend" --python-exit-code 1 -P scripts/print-head-smoke.py` from the project root.

## Steeplechase Face

The four user-supplied Steeplechase portraits come from the [original print](../assets/sprites/portraits/steeplechase.webp), [round sign](../assets/sprites/portraits/steeplechase-sign.webp), [Scream Zone photograph](../assets/sprites/portraits/steeplechase-coaster.webp) and [Coney Island History Project poster](../assets/sprites/portraits/steeplechase-poster.webp). Each crop follows the hair, ears and chin. Rebuild the three additional portraits with `node scripts/print-humans.mjs` using the paths in [the clipping register](../spec/clippings.json). The photograph includes a stock watermark. No licensing information accompanied these files. Confirm redistribution rights before publishing the game.

Each human keeps the same face on their phone, roster ticket, heart runner and fallback showdown ball. A whole orange remains a separate status marker. The [riderless horse](../assets/sprites/portraits/horse.webp) and [Oracle hands and stars](../assets/sprites/portraits/surround.webp) preserve the original collage layers. The Oracle’s blinking eye rides on Saturn.

## [Stars and Constellations, chart of the North and South Poles, 19th century](https://commons.wikimedia.org/wiki/File:STARS_and_CONSTELLATIONS_Chart_North_and_South_Pole_Star_Map.jpg)

Public domain, historical chart from the 19th century.

- `cut-atlas.jpg`

## [Pepsodent advertisement, The American Legion Weekly, September 1919](https://commons.wikimedia.org/wiki/File:Pepsodent_advertisement,_The_American_Legion_Weekly,_September_1919.jpg)

Public domain in the United States, published in 1919.

- `cut-smile.jpg`

## [Smiling beauty, 1911. Library of Congress, LC-DIG-ppmsca-45565](https://www.loc.gov/item/2018696192/)

Public domain in the United States, published in 1911.

- `cut-45565.jpg`

## [The Barnum and Bailey greatest show on earth, Strobridge Lithograph Co., 1899](https://www.loc.gov/item/2018653271/)

Public domain in the United States, published in 1899.

- `cut-54834.jpg`

## [Adam Forepaugh and Sells Brothers enormous shows combined, 1896](https://www.loc.gov/resource/ppmsca.54880/)

Public domain in the United States, published in 1896.

- `cut-54880.jpg`

## [Great horses in a great race, J. Cameron for Currier & Ives, New York, 1891](https://www.loc.gov/pictures/item/2006676683/)

Public domain in the United States, published in 1891. Library of Congress, LC-DIG-pga-03207.

- `horse.jpg`

## [The Barnum and Bailey greatest show on earth. 20 mad-cap merry-makers, Strobridge Lithograph Company, 1897](https://www.loc.gov/resource/ppmsca.55168/)

Public domain in the United States, published in 1897. Library of Congress, LC-DIG-ppmsca-55168.

- `horse-circus.jpg`

## [Carnival figure dressed as a jester with a glass of beer and a marotte, René Ackermann, 1906–1918](https://www.loc.gov/resource/ppmsca.78899/)

Public domain in the United States, published before 1920. Library of Congress, LC-DIG-ppmsca-78899.

- `prop-glass.jpg` · [Library of Congress scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/78800/78899v.jpg)


## [Desk Stand for Two-Wire System, figure 400 from Cyclopedia of Telephony and Telegraphy, volume 2, American School of Correspondence, Chicago, 1919](https://www.gutenberg.org/files/33437/33437-h/33437-h.htm#Page_204)

Public domain in the United States. Project Gutenberg, ebook 33437, figure 400.

- `prop-phone.jpg`

## [John L. Sullivan, champion pugilist of the world, E. W. Kemble, published by William M. Clarke, New York, 1883](https://www.loc.gov/pictures/item/2003674652/)

Public domain in the United States, published in 1883. Library of Congress, LC-DIG-pga-05673.

- `prop-boxer.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 924, Chessmen and Checkers, 20 point](https://archive.org/details/americanspecimen00amerrich/page/924/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `checker-type.jpg`

## [Lévy et Neurdein réunis, La Roulette de Monte-Carlo, Règle du Jeu. Postcard, before 1910](https://commons.wikimedia.org/wiki/File:La_Roulette_de_Monte-Carlo_R%C3%A8gle_du_Jeu.jpg)

Public domain, Wikimedia Commons PD-old. Published before 1910. Crop of the printer's black and red inks at (451, 321, 101, 96).

- `checker-ink.jpg`

## [Ringling Bros. World’s Greatest Shows. Three specially famous lady aerialistic stars, Courier Litho. Co., Buffalo, 1900](https://www.loc.gov/pictures/item/2019635343/)

Public domain in the United States, published in 1900. Library of Congress, LC-DIG-ppmsca-55083.

- `title-1-b.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55083u/6032,803,568,901/full/0/default.jpg)
- `title-5-r.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55083u/2546,627,725,1156/full/0/default.jpg)

## [The Barnum and Bailey Greatest Show on Earth. Imre Kiralfy’s Columbus and the discovery of America, Strobridge Litho. Co., 1891](https://www.loc.gov/pictures/item/98500522/)

Public domain in the United States, published in 1891. Library of Congress, LC-DIG-ppmsca-54798.

- `title-2-i.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54700:54798u/609,1103,304,913/full/0/default.jpg)
- `title-4-o.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54700:54798u/4526,1103,628,951/full/0/default.jpg)
- `title-red-14-s.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54700:54798u/7663,1103,837,932/full/0/default.jpg)

## [The Barnum & Bailey Greatest Show on Earth. The world-famous Silbons, Strobridge Litho. Co., Cincinnati and New York, 1896](https://www.loc.gov/pictures/item/2002695273/)

Public domain in the United States, published in 1896. Library of Congress, LC-DIG-ppmsca-54807.

- `title-3-g.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54800:54807u/1988,1534,398,682/full/0/default.jpg)
- `title-6-a.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54800:54807u/2745,587,435,795/full/0/default.jpg)
- `title-9-e.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54800:54807u/6589,606,454,757/full/0/default.jpg)

## [The Barnum & Bailey Greatest Show on Earth. Wonderful performing geese, roosters and musical donkey, Strobridge Litho. Co., Cincinnati and New York, 1900](https://www.loc.gov/pictures/item/2002695266/)

Public domain in the United States, published in 1900. Library of Congress, LC-DIG-ppmsca-54860.

- `title-7-n.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54800:54860u/1718,953,563,809/full/0/default.jpg)
- `title-red-6-a.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:54800:54860u/3668,664,462,708/full/0/default.jpg)

## [Ringling Brothers World’s Greatest Shows, official program, Courier Litho. Co., Buffalo, 1905](https://www.loc.gov/pictures/item/2019635348/)

Public domain in the United States, published in 1905. Library of Congress, LC-DIG-ppmsca-55089.

- `title-10-h.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1770,2053,171,200/full/0/default.jpg)
- `title-14-s.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/2088,2047,247,212/full/0/default.jpg)
- `title-bill-1-b.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1100,1858,376,429/full/0/default.jpg)
- `title-bill-2-i.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1329,1523,212,418/full/0/default.jpg)
- `title-bill-3-g.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1547,1453,288,388/full/0/default.jpg)
- `title-bill-4-o.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1482,1776,223,441/full/0/default.jpg)
- `title-bill-5-r.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1053,1423,406,647/full/0/default.jpg)
- `title-bill-7-n.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1441,1511,282,406/full/0/default.jpg)
- `title-bill-13-d.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55089u/1970,1806,165,159/full/0/default.jpg)

## [Ringling Bros’ Worlds Greatest Shows, Courier Litho. Co., Buffalo, 1899](https://www.loc.gov/pictures/item/2019634243/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-55069.

- `title-13-d.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55069u/1414,1624,265,283/full/0/default.jpg)

## [Ringling Brothers World’s Greatest Shows. Hotly contested races in the Real Roman Hippodrome, Courier Litho. Co., Buffalo, 1899](https://www.loc.gov/resource/ppmsca.55073/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-55073.

- `title-red-2-i.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/2636,350,323,767/full/0/default.jpg)
- `title-red-3-g.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/3457,350,619,767/full/0/default.jpg)
- `title-red-4-o.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/3322,1049,390,444/full/0/default.jpg)
- `title-red-5-r.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/2018,282,659,901/full/0/default.jpg)
- `title-red-7-n.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/4694,350,632,794/full/0/default.jpg)
- `title-red-9-e.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/4075,1076,457,430/full/0/default.jpg)
- `title-red-10-h.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/3779,1049,444,444/full/0/default.jpg)
- `title-red-13-d.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55073u/3255,1399,659,484/full/0/default.jpg)

## [The Great Wallace Shows. Robert Stickney Jr., Courier Litho. Co., Buffalo, 1898](https://www.loc.gov/resource/ppmsca.55021/)

Public domain in the United States, published in 1898. Library of Congress, LC-DIG-ppmsca-55021.

- `title-bill-6-a.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55021u/3140,227,549,832/full/0/default.jpg)
- `title-bill-9-e.jpg` · [Original clipping](https://tile.loc.gov/image-services/iiif/master:pnp:ppmsca:55000:55021u/3972,208,473,870/full/0/default.jpg)

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 775, Globe Gothic Bold](https://archive.org/details/americanspecimen00amerrich/page/775/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-globe.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 776, Globe Gothic Bold, Ranges advertisement](https://archive.org/details/americanspecimen00amerrich/page/776/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-display.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 774, Globe Gothic Bold, 42 point](https://archive.org/details/americanspecimen00amerrich/page/774/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-wide.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 732, Condensed Title Gothic No. 11](https://archive.org/details/americanspecimen00amerrich/page/732/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-title.jpg`
- `type-condensed.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 741, Franklin Gothic Condensed](https://archive.org/details/americanspecimen00amerrich/page/741/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-franklin.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 922, Advertising Figures No. 60](https://archive.org/details/americanspecimen00amerrich/page/922/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-figures.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 862, Oliver Printype, printed through silk](https://archive.org/details/americanspecimen00amerrich/page/862/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-marks.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 895, Algebraic Signs No. 150](https://archive.org/details/americanspecimen00amerrich/page/895/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-math.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 391, Bodoni Bold](https://archive.org/details/americanspecimen00amerrich/page/391/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-bodoni.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 390, Bodoni Bold, 72 point](https://archive.org/details/americanspecimen00amerrich/page/390/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-finer.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 58, Century Expanded, 14 point](https://archive.org/details/americanspecimen00amerrich/page/58/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-century.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 734, Lining Gothic Condensed No. 521](https://archive.org/details/americanspecimen00amerrich/page/734/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-lining.jpg`

## [American Type Founders Company, American Specimen Book of Type Styles (1912), p. 736, Condensed Title Gothic No. 3, 60 point](https://archive.org/details/americanspecimen00amerrich/page/736/mode/1up)

Public domain in the United States. Internet Archive records NOT_IN_COPYRIGHT (1912 US publication). University of California Libraries scan.

- `type-story.jpg`

## [I am waiting for Barnum & Bailey, U.S. Lithograph Co., Cincinnati and New York, 1906](https://www.loc.gov/item/2018649382/)

Public domain in the United States, published in 1906. Library of Congress, LC-DIG-ppmsca-54864.

- `tiger-roar.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/54800/54864v.jpg)

## [Forepaugh & Sells Brothers shows combined coming, Strobridge Litho. Co., Cincinnati and New York, 1899](https://www.loc.gov/item/2018649352/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-54912.

- `tiger-stripes.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/54900/54912v.jpg)

## [Die Barnum & Bailey groesste Schaustellung der Welt. Wundervolle und lächerlich aufspielende Hunde, Strobridge Litho. Co., Cincinnati and New York, 1900](https://www.loc.gov/resource/ppmsca.54852/)

Public domain in the United States, published in 1900. Library of Congress, LC-DIG-ppmsca-54852.

- `tiger-ball.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/54800/54852v.jpg)

## [Forepaugh & Sells Brothers shows combined. The world famed Hanlon troupe, Strobridge Litho. Co., Cincinnati and New York, 1899](https://www.loc.gov/item/2002720230/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-54913.

- `tiger-fliers.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/54900/54913r.jpg)

## [Midway Elks street fair and carnival. Congress of all nation dancing girls, Courier Litho. Co., Buffalo, 1899](https://www.loc.gov/resource/ppmsca.55113/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-55113.

- `tiger-fair.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/55100/55113r.jpg)

## [The Great Forepaugh & Sells Brothers shows combined. The 5 famous Millettes, Strobridge Litho. Co., Cincinnati and New York, 1899](https://www.loc.gov/resource/ppmsca.54901/)

Public domain in the United States, published in 1899. Library of Congress, LC-DIG-ppmsca-54901.

- `tiger-flips.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/ppmsca/54900/54901r.jpg)

## [Total eclipse of the sun · Plate 3, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_003.](https://commons.wikimedia.org/wiki/File:Trouvelot_-_Total_eclipse_of_the_sun_-_1878.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-sun.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_003&t=w)

## [Partial eclipse of the moon · Plate 7, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_007.](https://commons.wikimedia.org/wiki/File:Trouvelot_-_Partial_eclipse_of_the_moon_-_1874.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-moon.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_007&t=w)

## [The planet Mars · Plate 8, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_008.](https://commons.wikimedia.org/wiki/File:Trouvelot_-_The_planet_Mars_-_1877.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-mars.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_008&t=w)

## [The planet Jupiter · Plate 9, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_009.](https://commons.wikimedia.org/wiki/File:Trouvelot_-_Jupiter_-_1880.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-jupiter.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_009&t=w)

## [The planet Saturn · Plate 10, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_010.](https://commons.wikimedia.org/wiki/File:Trouvelot_-_The_planet_Saturn_-_1874.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-saturn.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_010&t=w)

## [The November meteors · Plate 12, The Trouvelot Astronomical Drawings, Étienne Léopold Trouvelot, 1882. NYPL TROUVELOT_012.](https://commons.wikimedia.org/wiki/File:Trouvelot-_The_November_meteors._-_1868.jpg)

Public domain. New York, Charles Scribner’s Sons, 1882. Artist died 1895. Scan from The New York Public Library.

- `seance-meteors.jpg` · [Scan](https://images.nypl.org/index.php?id=TROUVELOT_012&t=w)

## [Thurston Kellar's successor. · Strobridge & Co. Lith., c1908.](https://www.loc.gov/pictures/item/2014635622/)

Public domain in the United States, published before 1931. Library of Congress Prints & Photographs Division. No known restrictions on publication.

- `seance-glance.jpg` · [Scan](https://cdn.loc.gov/master/pnp/cph/3g10000/3g13000/3g13400/3g13437u.tif)

## [Modern Magic. A practical treatise on the art of conjuring, p. 149. Professor Hoffmann, G. Routledge and Sons, 1885.](https://archive.org/details/modernmagicpract00hoff_0/page/149/mode/1up)

Public domain. Engraving published in London and New York in 1885. Cropped to the figure.

- `seance-palm.jpg` · [Scan](https://archive.org/download/modernmagicpract00hoff_0/modernmagicpract00hoff_0/page/149.jpg)

## [Fan, American or European, 1890s, 1980.126.15a](https://www.metmuseum.org/art/collection/search/107440)

Public domain, The Metropolitan Museum of Art Open Access (CC0), object 107440.

- `bloom-plumes.jpg` · [Scan](https://images.metmuseum.org/CRDImages/ci/web-large/1980.126.15a.jpg)

## [Pendant of Pelican-in-her-piety, 19th century, 17.190.909](https://www.metmuseum.org/art/collection/search/193694)

Public domain, The Metropolitan Museum of Art Open Access (CC0), object 193694.

- `bloom-pelican.jpg` · [Scan](https://images.metmuseum.org/CRDImages/es/web-large/DP-35227-001.jpg)

## [Reinhold Vasters, Pendant, 16th century, with 19th century additions, 41.100.30](https://www.metmuseum.org/art/collection/search/198737)

Public domain, The Metropolitan Museum of Art Open Access (CC0), object 198737.

- `bloom-necklace.jpg` · [Scan](https://images.metmuseum.org/CRDImages/es/web-large/DP-35233-001.jpg)

## [Butterflies, plate IV — William S. Furneaux, Butterflies and Moths (British) 1894](https://www.gutenberg.org/ebooks/34131)

Public domain in the United States, original publication in 1894. Project Gutenberg, ebook 34131.

- `bloom-redwing.jpg` · [Scan](https://www.gutenberg.org/files/34131/34131-h/images/i_372.jpg)

## [Drink Coca-Cola 5 cents, 1890s](https://www.loc.gov/pictures/item/2004671509/)

Public domain in the United States, published in the 1890s. Library of Congress, LC-DIG-pga-04657.

- `bloom-plum.jpg` · [Scan](https://tile.loc.gov/storage-services/service/pnp/pga/04600/04657v.jpg)

## [Owen Jones, The Grammar of Ornament, № XLVIII (48). Persian №5.](https://commons.wikimedia.org/wiki/File:The_grammar_of_ornament_1910_(139551317).jpg)

Public domain. Owen Jones (1809–1874), first published in 1856. This reproduction is from a printed edition published by 1910.

- `stock-j53.jpg` · [Scan](https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/The_grammar_of_ornament_1910_%28139551317%29.jpg/960px-The_grammar_of_ornament_1910_%28139551317%29.jpg)

## [Vincent van Gogh, The Starry Night, 1889](https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg)

Public domain, faithful reproduction of a painting. Wikimedia Commons public domain record.

- `stock-a1.jpg` · [Scan](https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg/1280px-Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg)

## [Vincent van Gogh, Wheat Field with Cypresses, 1889](https://commons.wikimedia.org/wiki/File:Vincent_van_Gogh_-_Wheat_Field_with_Cypresses_-_Google_Art_Project.jpg)

Public domain, faithful reproduction of a painting. Wikimedia Commons public domain record.

- `stock-a10.jpg` · [Scan](https://upload.wikimedia.org/wikipedia/commons/thumb/6/63/Vincent_van_Gogh_-_Wheat_Field_with_Cypresses_-_Google_Art_Project.jpg/1280px-Vincent_van_Gogh_-_Wheat_Field_with_Cypresses_-_Google_Art_Project.jpg)
