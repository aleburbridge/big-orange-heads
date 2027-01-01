"""Bake two side-on casting poses into assets/genie.blend."""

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
roll = (
    Matrix.Rotation(radians(-27), 3, "Z")
    @ Matrix.Rotation(radians(107), 3, "X")
    @ Matrix.Rotation(radians(19), 3, "Z")
)
# Turn the entire palm, including all five knuckles. Leave the jewel facing front.
rest = [wrist + roll @ (p - wrist) + lift if i < 101 else p + Vector((0, 29, 55)) for i, p in enumerate(basis)]


def rings(finger):
    if finger == 4:
        return [(3, 89, 92, 10), (91, 90, 93, 94), (96, 95, 97, 98), (99, 100)]
    root, start = 20 + 3 * finger, 33 + 14 * finger
    return [range(root, root + 4), *(range(i, i + 4) for i in range(start, start + 12, 4)),
            range(start + 12, start + 14)]


def center(points, ring):
    return sum((points[i] for i in ring), Vector()) / len(ring)


# Bone elevations in the open and casting silhouettes, then each digit’s yaw.
angles = [
    ((-12, -8, 5, 15), (-2, 28, 76, 106), -6),
    ((-20, -12, 0, 10), (-16, 15, 59, 96), 1),
    ((-31, -17, -1, 10), (-22, 14, 82, 107), 5),
    ((-59, -46, -18, 14), (-43, 6, 89, 115), 10),
    ((24, 7, -4), (40, 19, 4), -3),
]


def curl(points, finger, frame):
    elevations = angles[finger][frame]
    yaw = radians(angles[finger][2])
    sections = rings(finger)
    joints = [center(rest, ring) for ring in sections]
    joint = joints[0]
    turns = []
    for k, angle in enumerate(map(radians, elevations)):
        direction = Vector((cos(angle) * cos(yaw), sin(angle), cos(angle) * sin(yaw)))
        turns.append((joints[k + 1] - joints[k]).rotation_difference(direction))
    for k, turn in enumerate(turns):
        # Rotate the original bone, then rotate its entire joint cross section
        # halfway towards the next bone. No ring or bone is scaled.
        joint = joint + turn @ (joints[k + 1] - joints[k])
        orientation = turn.slerp(turns[k + 1], 0.5) if k + 1 < len(turns) else turn
        for i in sections[k + 1]:
            points[i] = joint + orientation @ (rest[i] - joints[k + 1])


for frame in range(2):
    points = rest.copy()
    for finger in range(5):
        curl(points, finger, frame)
    pose = hand.shape_key_add(name=f"spell.{frame:02}", from_mix=False)
    for point, (x, y, z) in zip(pose.data, points):
        point.co = ((x - cx) / 100, (cz - z) / 100, (cy - y) / 100)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
