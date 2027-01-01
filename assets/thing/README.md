# Thing-Thing Arena Classic source assets

The user supplied `Thing-Thing_Arena_Classic,kong.swf` (Kongregate edition). The adaptation uses its original artwork and effects. These third-party files have separate rights from the public-domain collage art. Check permission before redistributing them.

`library.zip` is the source asset collection. Entries are the original uncompressed SWF definition payloads keyed by tag type and character ID. The symbol names are in `symbols.json`. The archive includes artwork, fonts, animation timelines and audio, including tracks unused by the game. It stays outside the public directory. The browser never executes the SWF.

The browser uses these conversions in `public/thing`:

- The Boiler uses level 7 and the 87 frames of tileSet_8 (1840), ten 50 px tiles per row. The level data in `src/arcade/thing/boiler.json` stores the 80 columns and 79 populated rows, original collision rectangles in tile units and item markers (start, then five packs). The solid bottom row bounds play.
- Each actor row has eight 128 px frames with feet at (64, 110). The main character uses timelines 1414, 1410 and 1411. Zombies use 859, 860 and 865. The weapon follows the aim separately. The wheel uses a crop from the zombie idle pose.
- Object cells are 180 by 160, five per row. They include gun0 through gun20, the keycard (2304), first aid (2317), door pieces, flash and character parts. The fixed exit uses the original sign and doorway tiles.
- The title logo (`classic.webp`) comes from the Classic frame of title_name (38). The 43 glyphs in `hud.ttf` come from the vector alphabet (190). The host and controllers use uppercase lettering with a system fallback for other characters.
- The 800 by 80 bottom panel (`steel.webp`) uses hud_back (284). The double-resolution `hud.webp` sheet contains health, ammo and combo meters (293/295, 318/313, 308/303), the five cursor frames (298), key brackets (193), hourglass (2321) and the mission complete and timeout banners (2770, 2772). The controller uses the same meter artwork in `pulse.webp` and `rounds.webp`, a keycap (267) and the cursor in `reticle.webp`.
- Each row of `effects.webp` contains twelve 192 by 144 px cells. Rows 0–2 show the three casing types (535). Rows 3–6 hold stains and directed sprays (356, 1604, 1588, 1570). Rows 7–9 hold the blast, smoke and sparks (188, 662, 654). Rows 10–13 combine three zombie falls and a player fall with the corresponding character parts. The last rows hold muzzle flash (674), bullet (538) and three blood bursts (1648, 1623, 1579).
- Numbered MP3 effects retain their DefineSound IDs. The host loads the effects used for combat, pickups and outcomes and skips each clip's MP3 encoder delay. The SWF's main soundtrack is not loaded.
- [Arena music](../../public/thing/lasvegas.mp3) uses the stereo audio from the supplied `lasvegas.mp4`, converted to 160 kbps MP3. The host loops it during play and fades it out when the winner is decided. Check distribution rights separately for this recording.

The sprite sheets sample the original vector paths and display lists. Some Flash masks, filters, tint layers and animation frames are simplified.
