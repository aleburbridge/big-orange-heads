"""Bake the reviewed rig into canvas views, with one topology for all gestures."""

import json
import sys
from math import cos, radians, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

folder = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(folder))
from render import check_budget, checked_mesh, pose

arm = bpy.data.objects["Armature"]
hand = bpy.data.objects["Hand"]
cuff = bpy.data.objects["Cuff"].data
# Turn, tilt and roll use the sheet's camera convention. Positions anchor the
# gold-set cuff on each canvas. Negative scale mirrors a whole hand.
views = {
    "point": ("Sign 1", -40, 8, 95, 2.04, 444, 115),
    "palm": ("Default pose", 58, 7, 85, -1.80, 61, 165),
    "flinch": ("Rounded", 45, 4, 87, 1.74, 391, 166),
    "grip": ("Cup", 55, 17, 93, -2.00, 87, 166),
    "snowCup": ("Cup", 46, 33, 94, -1.89, 100, 157),
    "snowCurl": ("Rounded", 46, 33, 94, -1.89, 100, 157),
    "snowRelease": ("Default pose", 62, 46, 89, -1.89, 100, 157),
    "pinch": ("Pinch Large", -114, 12, 116, 1.97, 302, 100),
    "brim": ("Hold", -129, 12, 108, 1.97, 316, 106),
    "spell": ("Default pose", -110, 58, 87, -2.23, 130, 102),
    "cast": ("Grip 3", -110, 58, 87, -2.23, 130, 102),
    "slam": ("Grip", -18, 33, 86, 2.24, 352, 130),
}
for n, action in enumerate(["Grip", *(f"Sign {i}" for i in range(1, 6))]):
    views[f"count{n}"] = (action, -10, 2, 0, -1.65, 169, 388)


# Quads run around a digit from its base to its flat end. Identify each cap
# on the source mesh by its distal bone and use it to locate the fingertips.
def tip(digit):
    group = hand.vertex_groups[digit + "_Distal_R"].index

    def weight(i):
        return next(
            (g.weight for g in hand.data.vertices[i].groups if g.group == group), 0
        )

    cap = max(hand.data.polygons, key=lambda p: sum(weight(i) for i in p.vertices))
    return cap.vertices[:]


digits = {
    digit.lower(): tip(digit)
    for digit in ("Thumb", "Index", "Middle", "Ring", "Little")
}
# Walk three rows back from each tip to identify whole fingers for prop layering.
layers = {}
for digit, cap in digits.items():
    edges = set(cap)
    panels = set()
    for _ in range(3):
        row = [
            p
            for p in hand.data.polygons
            if len(edges.intersection(p.vertices)) >= 2 and p.index not in panels
        ]
        panels.update(p.index for p in row)
        edges = {v for p in row for v in p.vertices} - edges
    assert len(panels) == 13
    layers[digit] = sorted(panels)


def topology():
    faces = []
    for panel in hand.data.polygons:
        faces.append([*panel.vertices, "shell"])
    for panel in cuff.polygons:
        ids = list(panel.vertices)
        mat = cuff.materials[panel.material_index].name
        if mat.endswith("velvet"):
            surface = "band"
            assert ids[0] < 8 and ids[1] < 8
        elif mat == "Recess":
            surface = "shadow"
        else:
            surface = "stone"
            apex = ids.index(max(ids))
            ids = ids[apex:] + ids[:apex]
        faces.append([*(i + len(hand.data.vertices) for i in ids), surface])
    return faces


def occlusion(mesh):
    # Bake a single soft contact shadow per panel. In particular, the thumb
    # should cast a shadow where it folds across the other fingers.
    tree = BVHTree.FromPolygons(
        [v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons]
    )
    samples = 48
    directions = []
    for i in range(samples):
        r = sqrt((i + 0.5) / samples)
        theta = i * 2.399963
        directions.append(Vector((r * cos(theta), r * sin(theta), sqrt(1 - r * r))))
    shadows = []
    for panel in mesh.polygons:
        rotation = panel.normal.to_track_quat("Z", "Y")
        shade = 0
        for direction in directions:
            _, _, index, dist = tree.ray_cast(
                panel.center + panel.normal * 0.001, rotation @ direction, 0.06
            )
            if index is not None and index != panel.index:
                shade += 1 - dist / 0.06
        shadows.append(round(shade / samples, 2))
    return shadows


def bake(action, turn, tilt, roll, scale, x, y):
    pose(arm, action)
    mesh = checked_mesh(hand, action)
    check_budget(mesh, cuff)
    rotation = (
        Matrix.Rotation(radians(roll), 3, "Z")
        @ Matrix.Rotation(radians(tilt), 3, "X")
        @ Matrix.Rotation(radians(turn + 90), 3, "Y")
    )

    def project(v):
        u, v, w = rotation @ (v.co * 1000 - Vector((-3, -28, -1)))
        return [
            round(x + u * scale, 2),
            round(y - v * abs(scale), 2),
            round(w * abs(scale), 2),
        ]

    vertices = [project(v) for data in (mesh, cuff) for v in data.vertices]
    return {"vertices": vertices, "mirror": scale < 0, "shade": occlusion(mesh)}


faces = topology()
poses = {name: bake(*view) for name, view in views.items()}
print(len(poses), "poses,", len(faces), "panels each")
out = folder.parents[1] / "src/genie/pieces/hands.json"
out.write_text(
    json.dumps(
        {"faces": faces, "digits": digits, "layers": layers, "poses": poses},
        separators=(",", ":"),
        allow_nan=False,
    )
    + "\n"
)
