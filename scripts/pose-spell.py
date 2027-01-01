"""Pose the Genie's existing palm over the player in assets/genie.blend."""

from math import atan2, cos, sin

import bpy

hand = bpy.data.objects["palm"]
cx, cy, cz = hand["origin"]
keys = hand.data.shape_keys.key_blocks
pose = keys.get("spell") or hand.shape_key_add(name="spell", from_mix=False)


def put(i, x, y, depth):
    pose.data[i].co = ((x - cx) / 100, (cz - depth) / 100, (cy - y) / 100)


# Keep the gold cuff and its setting intact. The hand turns palm down at the wrist.
for i in range(101, len(pose.data)):
    x, y, z = keys[0].data[i].co * 100
    put(i, cx + x, cy - z + 24, cz - y)

for indices, row in [
    ([0, 1, 4, 6, 8], [(94, 242, 0), (85, 224, 25), (76, 201, 33), (64, 177, 18), (55, 154, 0)]),
    ([3, 2, 5, 7, 9], [(143, 215, -6), (138, 198, 22), (128, 179, 34), (117, 161, 19), (108, 152, 0)]),
    ([11, 10, 12, 13, 14], [(197, 198, -14), (189, 175, 26), (176, 143, 49),
                              (167, 125, 29), (158, 117, 6)]),
    ([16, 15, 17, 18, 19], [(242, 166, -8), (235, 146, 29), (232, 113, 49),
                              (218, 92, 28), (208, 83, 9)]),
    # Thumb sweeps under the open space below the fingertips.
    (range(89, 101), [(159, 196, 13), (204, 213, 20), (199, 230, -5), (177, 178, 20),
                      (218, 195, 17), (225, 181, -7), (256, 221, 21), (252, 237, -6),
                      (261, 205, 18), (263, 192, -2), (286, 218, 5), (285, 197, 5)]),
]:
    for i, point in zip(indices, row):
        put(i, *point)

# Stagger the knuckles in depth and curl each finger in its own plane.
roots = [(271, 165, 0), (270, 132, 43), (261, 99, 56), (248, 76, 29), (230, 60, 1)]
fingers = [
    [(336, 139, 33, 42), (374, 143, 34, 37), (383, 173, 31, 34), (378, 193, 26, 20)],
    [(341, 91, 64, 43), (397, 106, 65, 39), (413, 137, 58, 34), (411, 157, 47, 21)],
    [(322, 60, 31, 39), (372, 63, 33, 37), (397, 86, 28, 30), (398, 104, 18, 18)],
    [(284, 33, 4, 34), (324, 27, 5, 31), (342, 45, 3, 26), (345, 59, -3, 16)],
]
for finger, rings in enumerate(fingers):
    a, b = roots[finger:finger + 2]
    for j, t in enumerate((0, 0.29, 0.71, 1)):
        x, y, z = [u + t * (v - u) for u, v in zip(a, b)]
        put(20 + 3 * finger + j, x, y, z + (10 if j in (1, 2) else 0))
    prev = [(u + v) / 2 for u, v in zip(a, b)]
    for j, (x, y, depth, width) in enumerate(rings):
        tip = j == 3
        end = rings[j + 1] if not tip else (x, y)
        angle = atan2(end[1] - prev[1], end[0] - prev[0])
        profile = [(0.5, 0), (-0.5, 0)] if tip else [(0.21, 12), (0.5, -5), (-0.21, 12), (-0.5, -5)]
        for k, (t, bulge) in enumerate(profile):
            put(33 + 14 * finger + 4 * j + k, x - width * t * sin(angle),
                y + width * t * cos(angle), depth + bulge)
        prev = (x, y)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
