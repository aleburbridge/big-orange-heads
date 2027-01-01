"""Bake the palm-down cast in assets/genie.blend at the Genie's 20 fps."""

from math import cos, radians, sin

import bpy
from mathutils import Matrix, Vector

hand = bpy.data.objects["palm"]
cx, cy, cz = hand["origin"]
keys = hand.data.shape_keys.key_blocks
for key in list(keys)[1:]:
    if key.name.startswith("spell"):
        hand.shape_key_remove(key)


def position(point):
    x, y, z = point.co * 100
    return Vector((cx + x, cy - z, cz - y))


basis = [position(p) for p in keys[0].data]
wrist = Vector((75, 179, 18))
lift = Vector((0, 21, 0))
roll = Matrix.Rotation(radians(-39), 3, "Z") @ Matrix.Rotation(radians(163), 3, "X")
# Turn the entire palm, including all five knuckles. Leave the jewel facing front.
rest = [wrist + roll @ (p - wrist) + lift if i < 101 else p + Vector((0, 29, 0)) for i, p in enumerate(basis)]


def rings(finger):
    if finger == 4:
        return [(3, 89, 92, 10), (91, 90, 93, 94), (96, 95, 97, 98), (99, 100)]
    root, start = 20 + 3 * finger, 33 + 14 * finger
    return [range(root, root + 4), *(range(i, i + 4) for i in range(start, start + 12, 4)),
            range(start + 12, start + 14)]


def center(points, ring):
    return sum((points[i] for i in ring), Vector()) / len(ring)


# Elevation of each successive bone at the beginning and end of the cast.
# The closer digits follow a little later, with a slight turn towards the viewer.
angles = [
    ((-5, -7, 3, 12), (8, 40, 86, 108), -6),
    ((-8, -9, 0, 9), (0, 22, 75, 102), 1),
    ((-12, -10, 4, 15), (-7, 15, 65, 93), 5),
    ((-20, -11, 0, 12), (-15, 6, 50, 86), 10),
    ((33, 16, 8), (23, 2, -21), -3),
]


def curl(points, finger, time):
    start, end, yaw = angles[finger]
    sections = rings(finger)
    joints = [center(rest, ring) for ring in sections]
    joint = joints[0]
    turns = []
    for k, (a, b) in enumerate(zip(start, end)):
        t = min(1, max(0, (time - 0.035 * (finger + k)) / 0.79))
        angle = radians(a + (b - a) * t * t * (3 - 2 * t))
        direction = Vector((cos(angle) * cos(radians(yaw)), sin(angle), cos(angle) * sin(radians(yaw))))
        turns.append((joints[k + 1] - joints[k]).rotation_difference(direction))
    for k, turn in enumerate(turns):
        # Rotate the original bone, then rotate its entire joint cross section
        # halfway towards the next bone. No ring or bone is scaled.
        joint = joint + turn @ (joints[k + 1] - joints[k])
        orientation = turn.slerp(turns[k + 1], 0.5) if k + 1 < len(turns) else turn
        for i in sections[k + 1]:
            points[i] = joint + orientation @ (rest[i] - joints[k + 1])


for frame in range(19):
    points = rest.copy()
    for finger in range(5):
        curl(points, finger, frame / 18)
    pose = hand.shape_key_add(name=f"spell.{frame:02}", from_mix=False)
    for point, (x, y, z) in zip(pose.data, points):
        point.co = ((x - cx) / 100, (cz - z) / 100, (cy - y) / 100)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
