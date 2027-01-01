# Genie hand studies

[Opal](Opal.png) starts with the five-to-one countdown, then shows signals, pointing, offering, pinching and gripping. [Amber](Amber.png) turns the same right hand through casting, catching, releasing and reaching views. The 60 views use 31 distinct actions. Each cell fits the whole hand with a uniform zoom. Compare the relative lengths within each hand.

[Genie.blend](Genie.blend) contains the editable armature, weighted mesh, poses, flared cuff and both palettes. Select the armature in the Action Editor and choose a pose at frame 1. Enable viewport overlays to see the bones. These studies use a denser mesh than the game's 192-triangle hands. They do not change the live game.

## Source and adjustments

Miodrag Sejic (DigitalN8m4r3) released the [Godot XR Tools hand models](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/About.md) under [CC0 1.0](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/License.md). The [pose catalogue](https://godotvr.github.io/godot-xr-tools/docs/hand_poses/) shows the original gestures.

The studies keep the low-resolution hand, weights, joint positions and bone lengths. The armature preserves volume as it bends. A light smoothing pass softens tight folds. Several grips borrow curled fingers from the same rig's Horns and Sign 3 actions. The thumb turns across the fingers in the fist. For Hold, OK and Pinch Tight, the index closes toward the thumb until the pads nearly touch. The cuff, stones, lacquer and lighting are specific to the Genie.

## Render from the repository root

With Blender 4.5.3 LTS, run the following command to check the bone lengths, joint connections and intersections between nonadjacent faces and render both PNGs.

```sh
blender -b -Y assets/genie-hands/Genie.blend --python-exit-code 1 -P assets/genie-hands/render.py
```

The two lists in [render.py](render.py) follow reading order. Each entry sets the action, turn from palm view, tilt toward the camera and rotation on the page in degrees.

To recreate the editable file from scratch, put [hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/hand_r.blend) and [animations_hand_r.blend](https://raw.githubusercontent.com/GodotVR/godot-xr-tools/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands/blend/animations/animations_hand_r.blend) together in a source directory. This command replaces Genie.blend, including any hand edits. Substitute the path to your local source directory.

```sh
blender -b -Y /path/to/source/hand_r.blend --python-exit-code 1 -P assets/genie-hands/build.py
```
