"""Run with Blender in background mode on assets/genie.blend."""
import json
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1] / "src" / "genie"
MASKS = ("tiki", "oni", "plague", "cat", "majora", "bat")
PIECES = ("bejeweled", "drama", "point", "palm", "count", "lamp")


def export(obj):
    # Object locations arrange the gallery. Each local origin anchors a game pose.
    mesh = obj.data
    cx, cy, cz = (obj.parent or obj)["origin"]

    def compact(value):
        return round(value, 2) if round(value, 2) != round(value) else round(value)

    def position(v):
        x, y, z = (obj.matrix_local @ v.co if obj.parent else v.co) * 100
        return [compact(cx + x), compact(cy - z), compact(cz - y)]

    vertices = [position(v) for v in mesh.vertices]
    faces = []
    # Preserve Stephane's original panels so each gets one reflection.
    for panel in mesh.polygons:
        name = mesh.materials[panel.material_index].name
        surface = int(name[1:], 16) if name.startswith("#") else name
        # Reverse winding for the canvas's downward Y axis.
        a, *rest = panel.vertices
        faces.append([a, *reversed(rest), surface])
    result = dict(vertices=vertices, faces=faces)
    if mesh.shape_keys:
        for key in mesh.shape_keys.key_blocks[1:]:
            if key.name.startswith("spell."):
                # Only the digits move. Share the rigid palm and cuff across frames.
                points = [position(point) for point in key.data]
                if "spell" not in result:
                    result["spell"] = dict(base=points[:33], frames=[], cuff=points[101:])
                result["spell"]["frames"].append(points[33:101])
                continue
            changes = []
            for i, point in enumerate(key.data):
                delta = [compact(a - b) for a, b in zip(position(point), vertices[i])]
                if any(delta):
                    changes.append([i, *delta])
            result[key.name] = changes
    return result


# Load the separate chess pose without changing the gallery.
with bpy.data.libraries.load(str(ROOT.parents[1] / "assets" / "pinch.blend"), link=True) as (_, pieces):
    pieces.objects = ["pinch"]
pinch = export(pieces.objects[0])
(ROOT / "pieces" / "pinch.json").write_text(json.dumps(pinch, separators=(",", ":"), allow_nan=False) + "\n")

for name in MASKS + PIECES:
    data = export(bpy.context.scene.objects[name])
    path = ROOT / ("models" if name in MASKS else "pieces") / (name + ".json")
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n")
    print(name, sum(len(face) - 3 for face in data["faces"]), "triangles")

# Each alternate shell has a fitted copy of Stephane's setting.
# Bake each mount's tilt and scale into mask coordinates for the canvas.
jewels = {}
for name in MASKS + ("drama",):
    mount = bpy.context.scene.objects[name + "-gem"]
    gem = export(mount)
    x, y, z = mount.location * 100
    cx, cy, cz = mount.parent["origin"]
    gem["center"] = [round(v, 2) for v in (cx + x, cy - z, cz - y)]
    gem["scale"] = round(mount.scale.x, 3)
    jewels[name] = gem
(ROOT / "pieces" / "gems.json").write_text(
    json.dumps(jewels, separators=(",", ":"), allow_nan=False) + "\n"
)
