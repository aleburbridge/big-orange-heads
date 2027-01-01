"""Run in Blender on assets/genie.blend before export-genie.py.

Pose the existing palm for a side-on catch. Coordinates use the palm's
460 x 256 projection, with positive depth towards the viewer.
"""
from math import atan2, cos, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

hand = bpy.data.objects["palm"]
cx, cy, cz = hand["origin"]
keys = hand.data.shape_keys.key_blocks
basis = keys[0]


def cup_pose():
    name = "snowCup"
    key = keys.get(name) or hand.shape_key_add(name=name, from_mix=False)

    def put(i, x, y, depth):
        key.data[i].co = ((x - cx) / 100, (cz - depth) / 100, (cy - y) / 100)

    # Turn the cuff and wrist together, retaining all facets of the setting.
    for i in [0, 1, 4, 6, 8, *range(101, len(basis.data))]:
        x, y, z = basis.data[i].co * 100
        u, v = cx + x - 75, cy - z - 179
        put(i, 75 + u * cos(.27) - v * sin(.27), 181 + u * sin(.27) + v * cos(.27), cz - y)

    # Heel and underside support the bottom of the sphere at (252, 200).
    for indices, row in [
        ([3, 2, 5, 7, 9], [(112, 128, 0), (124, 160, 38), (134, 184, 58), (146, 211, 48), (153, 232, 6)]),
        (range(10, 15), [(165, 187, 60), (149, 135, 9), (197, 216, 66), (242, 236, 40), (286, 242, 5)]),
        (range(15, 20), [(214, 210, 68), (171, 144, 30), (275, 228, 65), (320, 221, 35), (342, 199, 6)]),
        # The thumb reaches round the far side, behind the snowball.
        (range(89, 101), [(120, 138, 28), (143, 112, 15), (135, 105, 0), (141, 161, 36),
                          (164, 136, 23), (174, 149, 2), (173, 90, 7), (165, 81, -8),
                          (189, 111, 9), (199, 123, -9), (200, 78, -10), (212, 97, -12)]),
    ]:
        for i, point in zip(indices, row):
            put(i, *point)

    # Each digit has a shared knuckle, three tapered rings and a two-point tip.
    roots = [(188, 156, 63), (237, 203, 76), (289, 212, 48), (324, 199, 8), (340, 179, -18)]
    cup = [
        [(253, 164, 98, 43), (282, 122, 106, 37), (293, 85, 103, 32), (300, 69, 91, 19)],
        [(310, 173, 77, 44), (336, 118, 65, 37), (331, 79, 58, 32), (323, 60, 49, 20)],
        [(345, 165, 27, 37), (361, 115, 20, 32), (353, 78, 9, 28), (340, 63, 4, 17)],
        [(362, 161, -12, 31), (373, 129, -22, 28), (368, 102, -30, 25), (355, 82, -34, 15)],
    ]
    for finger, rings in enumerate(cup):
        a, b = roots[finger:finger + 2]
        for j, t in enumerate([0, .29, .71, 1]):
            x, y, z = [u + t * (v - u) for u, v in zip(a, b)]
            put(20 + 3 * finger + j, x, y, z + (13 if j in (1, 2) else 0))

        prev = [(u + v) / 2 for u, v in zip(a, b)]
        for j, (x, y, depth, width) in enumerate(rings):
            tip = j == 3
            end = rings[j + 1] if not tip else (x, y)
            angle = atan2(end[1] - prev[1], end[0] - prev[0])
            profile = [(-.5, 0), (.5, 0)] if tip else [(-.21, 10), (-.5, -4), (.21, 12), (.5, -4)]
            for k, (t, bulge) in enumerate(profile):
                put(33 + 14 * finger + 4 * j + k, x - width * t * sin(angle),
                    y + width * t * cos(angle), depth + bulge)
            prev = (x, y)


def digits():
    for finger in range(4):
        root = 20 + 3 * finger
        start = 33 + 14 * finger
        yield [range(root, root + 4), *(range(i, i + 4) for i in range(start, start + 12, 4)),
               range(start + 12, start + 14)]
    yield [(3, 89, 92, 10), (91, 90, 93, 94), (96, 95, 97, 98), (99, 100)]


def center(key, ring):
    return sum((key.data[i].co for i in ring), Vector()) / len(ring)


def match_lengths(key):
    # Use the pose for joint directions and the default hand for bone lengths.
    # Shift whole rings so the sections retain their shape.
    for rings in digits():
        rest = [center(basis, ring) for ring in rings]
        target = [center(key, ring) for ring in rings]
        joint = target[0]
        for i in range(1, len(rings)):
            length = (rest[i] - rest[i - 1]).length
            joint = joint + (target[i] - target[i - 1]).normalized() * length
            for vertex in rings[i]:
                key.data[vertex].co += joint - target[i]


def release_pose():
    # Turn the entire default palm about the cuff. Never reposition its fingers.
    key = keys.get("snowRelease") or hand.shape_key_add(name="snowRelease", from_mix=False)
    pivot = Vector((75, 179, 44))
    turn = Matrix.Rotation(-0.86, 3, 'Y') @ Matrix.Rotation(0.14, 3, 'X') @ Matrix.Rotation(0.14, 3, 'Z')
    for point, original in zip(key.data, basis.data):
        x, y, z = original.co * 100
        local = Vector((cx + x, cy - z, cz - y)) - pivot
        u, v, depth = turn @ local + pivot
        point.co = ((u - cx) / 100, (cz - depth) / 100, (cy - v + 4) / 100)


cup_pose()
release_pose()
# A straight blend shortens the fingers partway through the catch.
curl = keys.get("snowCurl") or hand.shape_key_add(name="snowCurl", from_mix=False)
for point, start, end in zip(curl.data, keys["snowRelease"].data, keys["snowCup"].data):
    point.co = start.co.lerp(end.co, .5)
for name in ("snowCup", "snowCurl"):
    match_lengths(keys[name])
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(bpy.data.filepath)))
