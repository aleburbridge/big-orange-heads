# Genie hand studies

[Opal](Opal.png) starts with the five-to-one countdown, then shows signals, pointing, offering, pinching and gripping. [Amber](Amber.png) turns the same right hand through casting, catching, releasing and reaching views. The 60 views use 31 distinct actions. Each cell fits the whole hand with a uniform zoom. Compare the relative lengths within each hand.

[Genie.blend](Genie.blend) contains the editable armature, weighted mesh, poses, flared cuff and both palettes. Select the armature in the Action Editor and choose a pose at frame 1. Enable viewport overlays to see the bones. The game still uses its existing hand assets.

## Panel budget

Each view follows the [Genie model budget](../../docs/art.md#genie-masks). The 91 quads and 10 triangles give 192 triangles after triangulation, including the cuff and stones.

| Part | Quads | Triangles | After triangulation |
| --- | ---: | ---: | ---: |
| Palm, thumb and fingers | 80 | 2 | 162 |
| Cuff and settings | 11 | 8 | 30 |

[panels.py](panels.py) builds a single mesh shared by all gestures. Each finger bends at rows of four vertices, with the thumb joined to the side of the palm. The cuff shares the wrist outline. Materials add the gold bands and bezels. Each hand panel gets one reflection and a fine outline, so diagonal edges stay hidden.

## Source and adjustments

Miodrag Sejic (DigitalN8m4r3) released the [Godot XR Tools hand models](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/About.md) under [CC0 1.0](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/License.md). The [pose catalogue](https://godotvr.github.io/godot-xr-tools/docs/hand_poses/) shows the original gestures.

The studies keep the rig's joint positions and bone lengths. The palm and fingers draw their positions and weights from nearby vertices on the source hand. The wrist stays anchored to the cuff. The fingers widen slightly across each joint to keep their original volume with fewer sides. Several grips borrow curled fingers from the same rig's Horns and Sign 3 actions. The thumb turns across the fingers in the fist. For Hold, OK and Pinch Tight, the index closes toward the thumb until the pads nearly touch. The cuff, stones, lacquer and lighting are specific to the Genie.

## Render from the repository root

With Blender 4.5.3 LTS, run the following command to check the triangle count, number of quads, bone lengths, joint connections and intersections between nonadjacent hand faces and render both PNGs.

```sh
blender -b -Y assets/genie-hands/Genie.blend --python-exit-code 1 -P assets/genie-hands/render.py
```

The two lists in [render.py](render.py) follow reading order. Each entry sets the action, turn from palm view, tilt toward the camera and rotation on the page in degrees.

To recreate the editable file from scratch, put [hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/hand_r.blend) and [animations_hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/animations/animations_hand_r.blend) together in a source directory. This command replaces Genie.blend, including any hand edits. Substitute the path to your local source directory.

```sh
blender -b -Y /path/to/source/hand_r.blend --python-exit-code 1 -P assets/genie-hands/build.py
```
