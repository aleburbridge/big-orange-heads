"""Print the two reaction poses from assets/genie.blend without changing the gallery."""

import json
from pathlib import Path

import bpy
from mathutils import Vector

# Coordinates are measured in the mask printer's canvas. Sculpt the right
# cheek and mirror across the nose, preserving the original panel joins.
poses = {}


def pose(name, grin, gasp):
    obj = bpy.data.objects[name]
    cx, cy, _ = obj["origin"]
    verts = obj.data.vertices
    if not obj.data.shape_keys:
        obj.shape_key_add(name="Basis")
    poses[name] = {}
    for label, targets in [("grin", grin), ("gasp", gasp)]:
        key = obj.shape_key_add(name=label, from_mix=False)
        delta = []
        for index, (x, y) in targets.items():
            source = verts[index].co
            for v in verts:
                # Tiki's two cheeks have different depths. Match in projection.
                if abs(abs(v.co.x) - abs(source.x)) + abs(v.co.z - source.z) > 0.0001:
                    continue
                u = x if v.co.x >= 0 else -x
                new = Vector(((u - cx) / 100, v.co.y, (cy - y) / 100))
                key.data[v.index].co = new
                d = (new - v.co) * 100
                delta.append([v.index, round(d.x, 2), round(-d.z, 2), 0])
        poses[name][label] = sorted(delta)


pose(
    "bejeweled",
    {
        127: (167, 668),
        137: (106, 720),
        165: (104, 724),
        139: (109, 753),
        58: (0, 810),
        138: (52, 800),
        61: (0, 834),
        140: (45, 827),
        64: (0, 853),
        142: (38, 847),
    },
    {
        53: (0, 663),
        135: (53, 683),
        55: (0, 680),
        136: (41, 696),
        137: (69, 731),
        161: (0, 687),
        164: (40, 703),
        165: (64, 733),
        127: (77, 762),
        139: (65, 813),
        138: (39, 838),
        58: (0, 847),
        61: (0, 865),
        140: (47, 854),
        141: (82, 816),
        64: (0, 882),
        142: (49, 874),
        143: (94, 850),
        111: (124, 370),
        112: (228, 370),
        115: (135, 404),
        116: (225, 404),
        118: (144, 419),
        119: (215, 419),
        120: (145, 520),
        121: (219, 520),
        122: (159, 534),
        123: (231, 530),
    },
)
pose(
    "drama",
    {},
    {
        42: (0, 645),
        98: (35, 653),
        99: (67, 675),
        100: (85, 711),
        101: (91, 747),
        105: (85, 784),
        104: (65, 820),
        103: (34, 842),
        48: (0, 848),
        53: (0, 867),
        57: (0, 896),
        107: (129, 816),
        108: (169, 770),
        110: (125, 856),
        111: (150, 849),
    },
)
pose(
    "bat",
    {48: (0, 761), 47: (25, 759), 49: (91, 731), 50: (153, 682), 54: (156, 727)},
    {
        48: (0, 687),
        47: (32, 694),
        49: (63, 716),
        50: (86, 752),
        54: (92, 789),
        57: (83, 837),
        60: (54, 871),
        63: (0, 886),
    },
)
pose(
    "cat",
    {39: (14, 794), 41: (58, 819), 42: (0, 850), 43: (135, 759), 44: (107, 807)},
    {
        39: (32, 755),
        41: (65, 779),
        42: (0, 887),
        43: (66, 847),
        44: (38, 876),
        45: (73, 916),
    },
)
pose(
    "tiki",
    {
        152: (168, 690),
        153: (125, 677),
        150: (140, 637),
        151: (98, 675),
        149: (57, 699),
        155: (93, 762),
        147: (0, 786),
        145: (0, 795),
    },
    {
        134: (0, 670),
        148: (74, 683),
        150: (103, 728),
        152: (105, 784),
        154: (78, 855),
        144: (0, 881),
        137: (0, 696),
        149: (43, 705),
        151: (69, 738),
        153: (73, 775),
        155: (51, 827),
        145: (0, 849),
        146: (0, 697),
        147: (0, 848),
    },
)
# The carved lips sit over solid wood. Recess a dark panel behind the teeth.
poses["tiki"]["cavity"] = [137, 149, 151, 153, 155, 145, 143, 141, 139, 136, 0x190A26]
pose(
    "oni",
    {
        44: (119, 617),
        43: (80, 668),
        41: (43, 695),
        42: (0, 702),
        60: (19, 731),
        61: (53, 715),
        62: (93, 673),
        48: (102, 719),
        65: (103, 669),
    },
    {
        44: (77, 685),
        43: (53, 664),
        41: (28, 651),
        42: (0, 648),
        60: (18, 671),
        61: (44, 673),
        62: (68, 699),
        48: (79, 785),
        51: (0, 847),
        52: (33, 839),
        54: (63, 816),
        63: (16, 831),
        64: (51, 814),
        65: (75, 767),
        53: (0, 871),
        55: (84, 858),
    },
)


# The beak and horned shell have no mouth opening. Fit a pair of lacquer
# lips at the front of each, with a recessed dark cavity.
def lips(name, height, depth, scale):
    smile = [(0, -8), (54, -13), (101, -30), (145, -64), (121, 0), (77, 43), (0, 57)]
    gasp = [(0, -95), (43, -81), (71, -45), (81, 0), (71, 45), (43, 81), (0, 95)]
    faces = [[*range(12), 0x1A061E]]
    for i in range(12):
        j = (i + 1) % 12
        faces.append([i, 12 + i, 12 + j, j, 0xC53842 if i in range(3, 9) else 0x8B152B])

    def shape(rim):
        points = rim + [(-x, y) for x, y in rim[-2:0:-1]]
        return [
            (round(x * scale * k), round(height + y * scale * k), depth + z)
            for k, z in [(1, 0), (1.23, 18)]
            for x, y in points
        ]

    mesh = bpy.data.meshes.new(name + "-mouth")
    mesh.from_pydata(shape(smile), [], [f[:-1] for f in faces])
    mouth = bpy.data.objects.new(mesh.name, mesh)
    mouth.shape_key_add(name="grin")
    key = mouth.shape_key_add(name="gasp")
    for point, co in zip(key.data, shape(gasp)):
        point.co = co
    poses[name] = {
        "vertices": shape(smile),
        "faces": faces,
        "gasp": [[i, *map(int, p.co - v.co)] for i, (v, p) in enumerate(zip(mesh.vertices, key.data))],
    }


lips("plague", 725, 660, 0.83)
lips("majora", 671, 260, 0.88)
path = Path(__file__).resolve().parents[1] / "src/genie/pieces/reactions.json"
path.write_text(json.dumps(poses, separators=(",", ":")) + "\n")
