"""Build the editable Genie study from the two upstream XR Tools files. See README.md."""

import sys
from os import environ
from math import pi, radians
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion

# Open the upstream hand_r.blend, with animations_hand_r.blend in the same folder.
folder = Path(bpy.data.filepath).parent
output = Path(environ["BOH_BLENDER"]) / "genie-hands"
output.mkdir(parents=True, exist_ok=True)
assert Path(bpy.data.filepath).name == "hand_r.blend"

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from panels import build_panels
from render import A, B, intersections, pose, studio

with bpy.data.libraries.load(str(folder / "animations_hand_r.blend")) as (src, dst):
    dst.actions = src.actions
arm = bpy.data.objects["Armature"]
arm.animation_data_create()
arm.data.pose_position = "POSE"
hand = bpy.data.objects["mesh_Hand_low_R"]
hand.hide_set(False)
hand.name = "Hand"
for o in list(bpy.data.objects):
    if o not in (hand, arm):
        bpy.data.objects.remove(o, do_unlink=True)
for a in bpy.data.actions:
    a.use_fake_user = True
for p in hand.data.polygons:
    p.use_smooth = False
hand.data.materials.clear()
scene = bpy.context.scene


def material(name, color, metal=0, rough=0.38):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    mat.diffuse_color = (*color, 1)
    bs.inputs["Base Color"].default_value = mat.diffuse_color
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    return mat


gold = material("Burnished gold", (1, 0.48, 0.064), 0.78, 0.24)
light = material("Bright gold", (1, 0.71, 0.21), 0.7, 0.23)
inset = material("Recess", (0.085, 0.022, 0.024), 0.45, 0.35)


def palette(name, body, band, gem):
    return [
        material(name, body, 0.32, 0.32),
        material(name + " velvet", band, 0.23, 0.35),
        gold,
        light,
        inset,
        material(name + " stone", gem, 0.38, 0.17),
        material(name + " glint", (0.61, 1, 1), 0.32, 0.17),
        material(
            name + " depth",
            (0.026, 0.11, 0.48) if name == "Opal" else (0.005, 0.23, 0.23),
            0.46,
            0.21,
        ),
    ]


opal = palette("Opal", (0.425, 0.29, 0.8), (0.095, 0.046, 0.19), (0.16, 0.72, 1))
amber = palette(
    "Amber", (0.88, 0.15, 0.018), (0.145, 0.021, 0.048), (0.012, 0.87, 0.73)
)
hand.data.materials.append(opal[0])


build_panels(hand, opal)
hand.modifiers[0].use_deform_preserve_volume = True
bones = arm.pose.bones
quats = {}
for act in bpy.data.actions:
    pose(arm, act.name)
    quats[act.name] = {b.name: b.rotation_quaternion.copy() for b in bones}
arm.animation_data.action = None


def inspect():
    bpy.context.view_layer.update()
    return intersections(hand.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)


def choose(d, src, w):
    for b in bones:
        if b.name.startswith(d):
            b.rotation_quaternion = quats[src][b.name].slerp(Quaternion(), w)


# Use the relaxed finger curls from other actions on this same skeleton.
# The source grips otherwise fold several fingertips into the palm.
def adjust(name):
    choose("", name, 0)
    if name in [
        "Sign 1",
        "Sign 2",
        "Peace",
        "Pinch Tight",
        "Pinch Large",
        "Hold",
        "Thumb",
        "Grip",
        "Surfer",
    ]:
        if name not in ["Peace", "Sign 2"]:
            choose("Middle", "Horns", 0.05)
        choose("Ring", "Horns", 0.05)
        if name != "Surfer":
            choose("Little", "Sign 3", 0.03)
            # Leave space between flat ring and pinky fingertip panels.
            bpy.context.view_layer.update()
            rotate("Little_Metacarpal", "X", -1.25)
        if name in ["Thumb", "Grip", "Surfer"]:
            choose("Index", "Grip", 0.13)
    if name in ["Sign 2", "Peace", "Sign 1", "Grip", "Horns"]:
        choose("Thumb", name, 0.105)
    if name == "Sign 4":
        choose("Thumb", name, 0.21)
    if name == "Sign 3":
        choose("Thumb", name, 0.13)
    if name == "Straight":
        choose("", name, 0.14)
    if name == "PingPong":
        choose("", name, 0.13)
    if name == "Grip 1":
        choose("", name, 0.03)
    if name in ["Horns", "Metal"]:
        for d in ["Middle", "Ring"]:
            choose(d, name, 0.05)


def rotate(d, axis, angle):
    b = bones[d + "_R"]
    m = b.matrix.copy()
    b.matrix = (
        Matrix.Translation(m.translation)
        @ Matrix.Rotation(radians(angle), 4, axis)
        @ Matrix.Translation(-m.translation)
        @ m
    )
    bpy.context.view_layer.update()


def close_gap():
    bpy.context.view_layer.update()
    t = bones["Thumb_Distal_R"].tail
    i = bones["Index_Distal_R"].tail
    pivot = bones["Index_Proximal_R"].head
    return (i - pivot).cross(t - pivot).normalized()


# For the three contact poses find the last clear angle before the pads overlap.
for name in sorted({v[0] for v in A + B}):
    adjust(name)
    if name == "Grip":
        bpy.context.view_layer.update()
        rotate("Thumb_Metacarpal", "Z", 8.85)
    if name in ["Hold", "OK", "Pinch Tight"]:
        axis = close_gap()
        low, high = 0, {"Hold": 11, "OK": 4, "Pinch Tight": 16}[name]
        rotate("Index_Proximal", axis, high)
        assert inspect(), name
        for _ in range(10):
            angle = (low + high) * 0.5
            adjust(name)
            bpy.context.view_layer.update()
            rotate("Index_Proximal", axis, angle)
            if inspect():
                high = angle
            else:
                low = angle
        adjust(name)
        bpy.context.view_layer.update()
        # Leave room for quaternion rounding when Blender reloads the action.
        rotate("Index_Proximal", axis, low - 0.03)
    assert not inspect(), (name, inspect())
    act = bpy.data.actions[name]
    for fc in act.fcurves:
        if fc.data_path.endswith("rotation_quaternion"):
            fc.keyframe_points[0].co.y = arm.path_resolve(fc.data_path)[fc.array_index]
            fc.update()

# Keep the two stone palettes available in the file, including unused materials.
for m in amber:
    m.use_fake_user = True
for act in list(bpy.data.actions):
    if act.name not in {v[0] for v in A + B}:
        bpy.data.actions.remove(act)
pose(arm, "Default pose")
scene.name = "Genie hand"
studio(scene)
scene.camera.location = (-1, 0.07, 0)
scene.camera.rotation_euler = (0, -pi / 2, 0)
scene.camera.data.ortho_scale = 0.27
scene.render.filepath = "//Hand.webp"
scene.render.resolution_x = scene.render.resolution_y = 1000
arm.show_in_front = True
arm.data.display_type = "STICK"
for o in scene.objects:
    o.select_set(False)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.clip_start = 0.001
            space.region_3d.view_location = (0, 0.07, 0)
            space.region_3d.view_distance = 0.33
            space.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
            space.region_3d.view_perspective = "ORTHO"
            space.shading.color_type = "MATERIAL"
            space.overlay.show_overlays = False
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(output / "Genie.blend"), compress=True)
