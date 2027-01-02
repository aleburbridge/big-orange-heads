"""Print the two reaction poses from genie.blend without changing the gallery."""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from genie_glb import export, write_glb

# Coordinates are measured in the mask printer's canvas. Sculpt the right
# cheek and mirror across the nose, preserving the original panel joins.
poses = {}


def pose(name, grin, scowl):
    obj = bpy.data.objects[name]
    cx, cy, _ = obj["origin"]
    verts = obj.data.vertices
    if not obj.data.shape_keys:
        obj.shape_key_add(name="Basis")
    poses[name] = {}
    for label, targets in [("grin", grin), ("scowl", scowl)]:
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
        # Push the brow ridge down toward the nose and flare the outer corners.
        110: (43, 416),
        111: (125, 448),
        112: (217, 373),
        113: (265, 389),
        114: (88, 522),
        115: (130, 479),
        116: (218, 414),
        117: (258, 416),
        118: (136, 495),
        119: (218, 431),
        120: (146, 530),
        121: (220, 490),
        122: (153, 544),
        123: (232, 500),
        124: (132, 598),
        # Raise the upper lip and pull both corners below the jaw's center.
        53: (0, 677),
        135: (56, 684),
        55: (0, 693),
        136: (50, 702),
        137: (103, 735),
        161: (0, 703),
        164: (49, 712),
        165: (101, 745),
        127: (157, 805),
        139: (104, 786),
        138: (52, 764),
        58: (0, 753),
        61: (0, 784),
        140: (46, 790),
        141: (91, 811),
        142: (39, 831),
        143: (82, 857),
        128: (175, 795),
    },
)
pose(
    "bat",
    {48: (0, 761), 47: (25, 759), 49: (91, 731), 50: (153, 682), 54: (156, 727)},
    {
        12: (82, 435),
        14: (176, 381),
        17: (58, 526),
        19: (145, 475),
        20: (218, 423),
        25: (109, 551),
        26: (198, 480),
        48: (0, 683),
        47: (41, 690),
        49: (99, 731),
        50: (151, 811),
        54: (153, 828),
        56: (182, 865),
        57: (114, 820),
        60: (72, 795),
        63: (0, 783),
    },
)
pose(
    "cat",
    {39: (14, 794), 41: (58, 819), 42: (0, 850), 43: (135, 759), 44: (107, 807)},
    {
        11: (91, 453),
        12: (0, 457),
        13: (68, 555),
        14: (0, 521),
        15: (280, 321),
        16: (142, 448),
        18: (229, 419),
        19: (134, 498),
        24: (146, 530),
        39: (38, 765),
        41: (73, 788),
        42: (0, 791),
        43: (139, 881),
        44: (107, 866),
        45: (95, 919),
        62: (140, 807),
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
        # The left brow on Tiki sits eight units higher in the source.
        88: (10, 428),
        89: (113, 374),
        90: (116, 471),
        91: (18, 533),
        92: (203, 338),
        93: (189, 427),
        94: (262, 339),
        95: (245, 438),
        114: (10, 428),
        115: (113, 374),
        116: (116, 471),
        117: (18, 533),
        118: (203, 338),
        119: (189, 427),
        120: (262, 339),
        121: (245, 438),
        122: (228, 423),
        123: (242, 352),
        134: (0, 673),
        148: (64, 687),
        150: (135, 726),
        152: (162, 842),
        154: (110, 826),
        144: (0, 791),
        137: (0, 694),
        149: (50, 705),
        151: (99, 737),
        153: (124, 798),
        155: (82, 765),
        145: (0, 746),
        146: (0, 720),
        147: (0, 729),
    },
)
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
        14: (54, 430),
        19: (52, 492),
        21: (109, 487),
        22: (229, 388),
        24: (66, 509),
        26: (115, 505),
        27: (206, 444),
        31: (122, 538),
        44: (122, 716),
        43: (84, 683),
        41: (42, 659),
        42: (0, 651),
        60: (21, 704),
        61: (56, 713),
        62: (96, 739),
        48: (111, 812),
        51: (0, 748),
        52: (34, 750),
        54: (74, 778),
        63: (19, 711),
        64: (52, 724),
        65: (116, 758),
        47: (123, 748),
        49: (148, 780),
        56: (120, 839),
    },
)


# The beak and horned shell have no mouth opening. Fit a pair of lacquer
# lips at the front of each, with a recessed dark cavity.
def lips(name, height, depth, scale):
    smile = [(0, -8), (54, -13), (101, -30), (145, -64), (121, 0), (77, 43), (0, 57)]
    scowl = [(0, -56), (49, -45), (98, -14), (127, 62), (83, 27), (35, 9), (0, 6)]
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
    key = mouth.shape_key_add(name="scowl")
    for point, co in zip(key.data, shape(scowl)):
        point.co = co
    poses[name]["lips"] = {
        "vertices": shape(smile),
        "faces": faces,
        "scowl": [[i, *map(int, p.co - v.co)] for i, (v, p) in enumerate(zip(mesh.vertices, key.data))],
    }


# Slant the goggles and narrow the painted eyes above the separate lips.
pose(
    "plague",
    {},
    {
        0: (166, 236),
        7: (89, 297),
        6: (63, 364),
        42: (184, 245),
        43: (262, 215),
        44: (290, 305),
        47: (110, 412),
        48: (76, 359),
        49: (105, 306),
        50: (184, 281),
        51: (248, 244),
        52: (270, 302),
        55: (125, 395),
        56: (100, 368),
        57: (130, 323),
        58: (186, 345),
    },
)
pose(
    "majora",
    {},
    {
        10: (47, 443),
        11: (0, 480),
        12: (145, 396),
        13: (253, 342),
        18: (215, 391),
        19: (141, 440),
        27: (66, 485),
        26: (42, 515),
        29: (139, 470),
        28: (177, 445),
        35: (106, 490),
        37: (139, 487),
        36: (156, 475),
        43: (123, 496),
    },
)
lips("plague", 725, 660, 0.83)
lips("majora", 671, 260, 0.88)
meshes = {}
for name, shapes in poses.items():
    shell = export(bpy.data.objects[name])
    meshes[name] = dict(vertices=shell["vertices"], faces=shell["faces"],
                        grin=shapes["grin"], scowl=shapes["scowl"])
    if "lips" in shapes:
        meshes[name + "-lips"] = shapes["lips"]
write_glb("pieces/reactions.glb", meshes)
