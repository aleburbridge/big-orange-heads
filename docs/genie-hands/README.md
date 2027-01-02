# Genie hand studies

[Opal](../../assets/sprites/genie-hands/Opal.webp) starts with the five-to-one countdown, then shows signals, pointing, offering, pinching and gripping. [Amber](../../assets/sprites/genie-hands/Amber.webp) turns the same right hand through casting, catching, releasing and reaching views. The 60 views use 31 distinct actions. Each cell fits the whole hand with a uniform zoom. Compare the relative lengths within each hand.

Genie.blend contains the editable armature, weighted mesh, poses, flared cuff and both palettes. Select the armature in the Action Editor and choose a pose at frame 1. Enable viewport overlays to see the bones. The game uses the same hand, cuff and actions as these sheets.

## Panel budget

Each view follows the [Genie model budget](../art.md#genie-masks). The 91 quads and 10 triangles give 192 triangles after triangulation, including the cuff and stones.

| Part | Quads | Triangles | After triangulation |
| --- | ---: | ---: | ---: |
| Palm, thumb and fingers | 80 | 2 | 162 |
| Cuff and settings | 11 | 8 | 30 |

[panels.py](../../scripts/genie-hands/panels.py) builds a single mesh shared by all gestures. Each finger bends at rows of four vertices, with the thumb joined to the side of the palm. The cuff shares the wrist outline. Materials add the gold bands and bezels. Each hand panel gets one reflection and a fine outline, so diagonal edges stay hidden.

## Source and adjustments

Miodrag Sejic (DigitalN8m4r3) released the [Godot XR Tools hand models](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/About.md) under [CC0 1.0](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/License.md). The [pose catalogue](https://godotvr.github.io/godot-xr-tools/docs/hand_poses/) shows the original gestures.

The studies keep the rig's joint positions and bone lengths. The palm and fingers draw their positions and weights from nearby vertices on the source hand. The wrist stays anchored to the cuff. The fingers widen slightly across each joint to keep their original volume with fewer sides. Several grips borrow curled fingers from the same rig's Horns and Sign 3 actions. The thumb turns across the fingers in the fist. For Hold, OK and Pinch Tight, the index closes toward the thumb until the pads nearly touch. The cuff, stones, lacquer and lighting are specific to the Genie.

## Update the game

Set [`BOH_BLENDER`](../art.md#editing-the-genie-in-blender) and run these commands from the repository root after changing the rig or its camera views.

```sh
blender -b -Y "$BOH_BLENDER/genie-hands/Genie.blend" --python-exit-code 1 -P scripts/genie-hands/export.py
node scripts/print-genie.mjs
npm test -- src/genie src/arcade/penguins
```

[export.py](../../scripts/genie-hands/export.py) validates each action and writes [the shared topology and posed vertices](../../assets/models/genie/pieces/hands.glb). The view table lists action, turn, tilt, roll, signed zoom and cuff center. Negative zoom mirrors the hand. Each view bakes a contact shadow per panel. The renderer lights the panels with the selected mask’s lacquer.

The exporter finds the end of each finger by its distal bone weights and follows the neighboring panels back to the knuckle. The spell uses the tip centers. The printer and snowball animation use the finger panels to put props between digits. When adjusting camera angles, check both the grip and the wrist position against the [game artwork](../art.md#genie-hands).

## Render from the repository root

With Blender 4.5.3 LTS, run the following command to check the triangle count, number of quads, bone lengths, joint connections and intersections between nonadjacent hand faces and render both WebP sheets.

```sh
blender -b -Y "$BOH_BLENDER/genie-hands/Genie.blend" --python-exit-code 1 -P scripts/genie-hands/render.py
```

The two lists in [render.py](../../scripts/genie-hands/render.py) follow reading order. Each entry sets the action, turn from palm view, tilt toward the camera and rotation on the page in degrees.

To recreate the editable file from scratch, put [hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/hand_r.blend) and [animations_hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/animations/animations_hand_r.blend) together in a source directory. This command replaces Genie.blend, including any hand edits. Substitute the path to your local source directory.

```sh
blender -b -Y /path/to/source/hand_r.blend --python-exit-code 1 -P scripts/genie-hands/build.py
```
