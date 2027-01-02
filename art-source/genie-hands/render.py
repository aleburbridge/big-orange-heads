"""Validate the posed Genie mesh and render both contact sheets in Blender 4.5."""

from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# Each row uses (action, palm turn, pitch, screen rotation) in degrees.
A = [
    ("Sign 5", 0, 0, 0),
    ("Sign 4", -9, 2, 0),
    ("Sign 3", -14, 2, 0),
    ("Sign 2", -12, 2, 0),
    ("Sign 1", -13, 2, 0),
    ("Grip", -24, 17, 6),
    ("Thumb", -17, 8, 58),
    ("Horns", -12, 0, 11),
    ("Metal", 5, 0, 8),
    ("Surfer", -11, 0, -9),
    ("Sign 1", -40, 12, 85),
    ("Straight", 52, 7, 75),
    ("Default pose", 54, 11, 73),
    ("Rounded", 47, 5, 73),
    ("Cup", 62, 9, 71),
    ("OK", 43, 4, 3),
    ("Pinch Tight", 35, 12, 60),
    ("Pinch Flat", 54, 15, 101),
    ("Pinch Large", -65, 12, 125),
    ("Hold", -130, 12, 161),
    ("Grip 1", -25, 16, 15),
    ("Grip 2", -76, 20, 89),
    ("Grip 3", 35, 23, 110),
    ("Grip Shaft", 55, 17, 151),
    ("PingPong", -124, 18, 145),
    ("Default pose", 160, 18, 170),
    ("Rounded", 125, 14, 164),
    ("Pistol", -40, 12, 150),
    ("Pinch Up", -126, 20, 151),
    ("Sign 1", 148, 12, 139),
]
B = [
    ("Horns", -9, 7, 10),
    ("Surfer", 16, 2, 4),
    ("Peace", -18, 7, 14),
    ("Straight", -118, 18, 98),
    ("OK", -104, 12, 106),
    ("Default pose", -106, 26, 101),
    ("Rounded", -29, 51, 13),
    ("Grip", -17, 45, 14),
    ("Cup", -128, 35, 133),
    ("Pinch Middle", -98, 14, 156),
    ("Grip 5", 72, 12, 129),
    ("Pinch Ring", -128, 31, 151),
    ("Grip", -118, 8, 143),
    ("Default pose", -125, 35, 146),
    ("Rounded", -90, 26, 143),
    ("Pinch Flat", -82, 5, 147),
    ("Hold", 49, -16, 196),
    ("Sign 5", -160, 44, 190),
    ("Pinch Large", -95, 19, 138),
    ("Sign 1", -144, 16, 136),
    ("Straight", 178, 24, 180),
    ("Default pose", 158, 36, 200),
    ("Grip 4", 138, 42, 207),
    ("Grip 1", 15, -21, 195),
    ("Sign 5", 159, 12, 209),
    ("Rounded", 58, 4, 105),
    ("Cup", 38, 10, 82),
    ("Grip 5", 64, -12, 53),
    ("Thumb", -34, 8, 88),
    ("OK", 65, 3, -21),
]


def pose(arm, name):

    a = bpy.data.actions[name]
    arm.animation_data.action = a
    arm.animation_data.action_slot = a.slots[0]
    bpy.context.scene.frame_set(1)
    for b in arm.pose.bones:
        assert abs((b.tail - b.head).length - b.bone.length) < 1e-6
        if b.bone.use_connect:
            assert (b.head - b.parent.tail).length < 1e-6


def intersections(mesh):
    faces = [p.vertices[:] for p in mesh.polygons]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], faces)
    return [
        (a, b)
        for a, b in tree.overlap(tree)
        if a < b and set(faces[a]).isdisjoint(faces[b])
    ]


def checked_mesh(hand, name):
    mesh = bpy.data.meshes.new_from_object(
        hand.evaluated_get(bpy.context.evaluated_depsgraph_get())
    )
    clashes = intersections(mesh)
    if clashes:
        raise ValueError(f"{name} has intersecting panels {clashes}")
    # One reflection per quad, even when bending warps its two triangles.
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.normals_split_custom_set(
        [p.normal for p in mesh.polygons for _ in p.loop_indices]
    )
    return mesh


def check_budget(mesh, cuff):
    faces = [len(p.vertices) for data in (mesh, cuff) for p in data.polygons]
    assert set(faces) == {3, 4}
    assert faces.count(4) >= 50
    assert sum(n - 2 for n in faces) == 192


def studio(s):

    s.render.engine = "CYCLES"
    s.cycles.samples = 12
    s.cycles.max_bounces = 3
    s.cycles.use_denoising = True
    s.render.resolution_percentage = 100
    s.render.resolution_x = 2000
    s.render.resolution_y = 2240
    s.render.image_settings.file_format = "WEBP"
    s.render.image_settings.quality = 100
    s.render.image_settings.color_mode = "RGB"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - High Contrast"
    w = s.world = bpy.data.worlds.new(s.name + " studio")
    w.use_nodes = True
    n = w.node_tree.nodes
    bg = n.get("Background")
    bg.inputs[0].default_value = (0.245, 0.17, 0.39, 1)
    path = n.new("ShaderNodeLightPath")
    k = n.new("ShaderNodeMath")
    k.operation = "SUBTRACT"
    k.inputs[0].default_value = 1
    w.node_tree.links.new(path.outputs["Is Camera Ray"], k.inputs[1])
    w.node_tree.links.new(k.outputs[0], bg.inputs[1])

    def sun(name, axis, color, power, angle):
        l = bpy.data.lights.new(name, "SUN")
        l.color = color
        l.energy = power
        l.angle = radians(angle)
        o = bpy.data.objects.new(name, l)
        s.collection.objects.link(o)
        o.rotation_euler = Vector(axis).to_track_quat("Z", "Y").to_euler()
        o.location = axis

    sun("Softbox", (-0.67, 0.92, 0.58), (1, 0.89, 0.78), 4.6, 26)
    sun("Cool fill", (0.7, 0.1, 0.4), (0.55, 0.66, 1), 1.17, 32)
    sun("Edge", (0.28, 0.9, -0.55), (1, 0.82, 0.61), 5, 26)
    cam = bpy.data.cameras.new("Contact sheet")
    cam.type = "ORTHO"
    cam.ortho_scale = 5.6
    o = bpy.data.objects.new("Camera", cam)
    s.collection.objects.link(o)
    o.location = (0, 0, 6)
    s.camera = o


def sheet(key, views):
    folder = Path(__file__).resolve().parents[2] / "assets/sprites/genie-hands"
    arm = bpy.data.objects["Armature"]
    hand = bpy.data.objects["Hand"]
    cuff = bpy.data.objects["Cuff"]
    palette = [
        bpy.data.materials[m.name.replace("Opal", key)] for m in cuff.data.materials
    ]
    meshes = {}
    assert len(views) == 30

    s = bpy.data.scenes.new(key)
    studio(s)
    for i, (name, turn, tilt, roll) in enumerate(views):
        if name not in meshes:
            pose(arm, name)
            meshes[name] = checked_mesh(hand, name)
            check_budget(meshes[name], cuff.data)
        mesh = meshes[name]
        R = (
            Matrix.Rotation(radians(roll), 4, "Z")
            @ Matrix.Rotation(radians(tilt), 4, "X")
            @ Matrix.Rotation(radians(turn + 90), 4, "Y")
        )
        vs = [R @ v.co for data in (mesh, cuff.data) for v in data.vertices]
        lo, hi = [Vector(func(p) for p in zip(*vs)) for func in (min, max)]
        scale = min(0.86 / (hi.x - lo.x), 0.81 / (hi.y - lo.y), 5.15)
        center = Vector((i % 5 - 2, (2.5 - i // 5) * 5.6 / 6, 0))
        M = (
            Matrix.Translation(center - scale * (hi + lo) / 2)
            @ Matrix.Scale(scale, 4)
            @ R
        )
        for part, geo in [("Hand", mesh), ("Cuff", cuff.data)]:
            obj = bpy.data.objects.new(f"{key} {i + 1:02} {name} {part}", geo)
            s.collection.objects.link(obj)
            obj.matrix_world = M
            for slot, m in zip(obj.material_slots, palette):
                slot.link = "OBJECT"
                slot.material = m
    s.render.filepath = str(folder / (key + ".webp"))
    bpy.ops.render.render(scene=s.name, write_still=True)


if __name__ == "__main__":
    sheet("Opal", A)
    sheet("Amber", B)
