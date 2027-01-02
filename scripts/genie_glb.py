"""Bake Blender's canvas views into glTF meshes with their original painted panels."""

import json
import struct
from pathlib import Path

from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1] / "assets/models/genie"


def write_glb(path, meshes, *, extras=None):
    """Write named meshes. The canvas uses downward Y and 100 units per metre."""
    binary = bytearray()
    accessors = []
    views = []
    models = []
    nodes = []

    def accessor(values, target=None):
        offset = len(binary)
        if target == 34962:
            # POSITION, including the deltas used by morph targets.
            points = [(x / 100, -y / 100, z / 100) for x, y, z in values]
            for point in points:
                binary.extend(struct.pack("<3f", *point))
            spec = dict(componentType=5126, type="VEC3",
                        min=list(map(min, zip(*points))), max=list(map(max, zip(*points))))
        else:
            binary.extend(struct.pack(f"<{len(values)}H", *values))
            spec = dict(componentType=5123, type="SCALAR")
        view = dict(buffer=0, byteOffset=offset, byteLength=len(binary) - offset)
        if target:
            view["target"] = target
        binary.extend(b"\0" * (-len(binary) % 4))
        views.append(view)
        accessors.append(dict(bufferView=len(views) - 1, count=len(values), **spec))
        return len(accessors) - 1

    for name, mesh in meshes.items():
        vertices = mesh["vertices"]
        panels = mesh["faces"]
        triangles = []
        for *ids, _ in panels:
            # Preserve the original polygon order separately from the triangles.
            # A handful of masks and lips have concave panels.
            for a, b, c in tessellate_polygon([[vertices[i] for i in ids]]):
                triangles.extend([ids[a], ids[c], ids[b]])
        primitive = dict(attributes=dict(POSITION=accessor(vertices, 34962)),
                         indices=accessor(triangles, 34963))
        meta = dict(
            panels=accessor([i for panel in panels for i in panel[:-1]]),
            sizes=[len(panel) - 1 for panel in panels],
            surfaces=[panel[-1] for panel in panels],
        )
        for key in ("center", "scale", "shade", "mirror"):
            if key in mesh:
                meta[key] = mesh[key]
        model = dict(name=name, primitives=[primitive], extras=meta)
        shapes = [key for key in mesh if key not in ("vertices", "faces") and key not in meta]
        if shapes:
            meta["targetNames"] = shapes
            primitive["targets"] = []
            for key in shapes:
                delta = [(0, 0, 0)] * len(vertices)
                for index, *offset in mesh[key]:
                    delta[index] = offset
                primitive["targets"].append(dict(POSITION=accessor(delta, 34962)))
            model["weights"] = [0] * len(shapes)
        nodes.append(dict(name=name, mesh=len(models)))
        models.append(model)

    doc = dict(asset=dict(version="2.0", generator="Big Orange Heads Blender exporter"),
               scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
               meshes=models, accessors=accessors, bufferViews=views,
               buffers=[dict(byteLength=len(binary))])
    if extras:
        doc["extras"] = extras
    header = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    header += b" " * (-len(header) % 4)
    out = ROOT / path
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(
        struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(binary))
        + struct.pack("<I4s", len(header), b"JSON") + header
        + struct.pack("<I4s", len(binary), b"BIN\0") + binary
    )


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
            changes = []
            for i, point in enumerate(key.data):
                delta = [compact(a - b) for a, b in zip(position(point), vertices[i])]
                if any(delta):
                    changes.append([i, *delta])
            result[key.name] = changes
    return result
